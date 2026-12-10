// Supabase Edge Function: fetch-ceu-opportunities
// The "helper" that fills the CEU opportunities feed. Called once a day by a Supabase scheduled job.
//
// Safety:
//   * Needs BOTH a valid Supabase JWT (leave "Verify JWT" ON) AND the secret header x-cron-secret.
//   * Secrets (CRON_SECRET, BOT_CONTACT) are function environment variables. Never in the repo or chat.
//   * Only the hosts listed in SOURCES are ever contacted. robots.txt is honoured. See logic.ts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { ASPEN_HOSTS, ASPEN_PAGE_URL, parseAspenWebinars } from './aspen.ts'
import { BOT_NAME, runSource, safeEqual, userAgentFor, type CleanRow, type FetchResult, type SourceDef } from './logic.ts'

const SOURCES: SourceDef[] = [{ key: 'aspen', hosts: ASPEN_HOSTS, pageUrl: ASPEN_PAGE_URL, parse: parseAspenWebinars }]

const MAX_BYTES = 1_500_000
const MAX_HOPS = 3

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function readCapped(res: Response): Promise<string | null> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const all = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    all.set(c, at)
    at += c.byteLength
  }
  return new TextDecoder().decode(all)
}

function makeFetchText(userAgent: string) {
  return async (url: string, hosts: string[]): Promise<FetchResult> => {
    let target = url
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const u = new URL(target)
      if (u.protocol !== 'https:' || !hosts.includes(u.hostname)) return { ok: false, status: 400, text: '' }
      try {
        const res = await fetch(u, {
          redirect: 'manual',
          headers: { 'User-Agent': userAgent, Accept: 'text/html,text/plain;q=0.9' },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location')
          if (!loc) return { ok: false, status: res.status, text: '' }
          target = new URL(loc, u).toString()
          continue
        }
        const text = await readCapped(res)
        if (text === null) return { ok: false, status: 413, text: '' }
        return { ok: res.status >= 200 && res.status < 300, status: res.status, text }
      } catch {
        return { ok: false, status: 0, text: '' }
      }
    }
    return { ok: false, status: 310, text: '' }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply(405, { ok: false })

  const secret = Deno.env.get('CRON_SECRET') ?? ''
  const contact = Deno.env.get('BOT_CONTACT') ?? ''
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (secret.length < 24 || !contact || !url || !serviceKey) return reply(500, { ok: false, message: 'Not configured.' })
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', secret)) return reply(401, { ok: false })

  const db = createClient(url, serviceKey, { auth: { persistSession: false } })
  const fetchText = makeFetchText(userAgentFor(contact))
  const results: Record<string, { status: string; count: number | null }> = {}

  for (const src of SOURCES) {
    const out = await runSource(src, {
      now: new Date(),
      contact,
      fetchText,
      getStatus: async (key) => {
        const { data } = await db.from('ceu_source_status').select('enabled, last_run_at').eq('source', key).maybeSingle()
        return data ?? null
      },
      upsertRows: async (rows: CleanRow[]) => {
        const { error } = await db.from('ceu_opportunities').upsert(rows, { onConflict: 'url' })
        if (error) console.error(`${BOT_NAME}: save failed:`, error.message)
        return !error
      },
      deleteOld: async (key, cutoff) => {
        await db.from('ceu_opportunities').delete().eq('source', key).lt('starts_on', cutoff).or(`ends_on.is.null,ends_on.lt.${cutoff}`)
      },
      saveStatus: async (key, status, count, message) => {
        await db.from('ceu_source_status').update({ last_run_at: new Date().toISOString(), last_status: status, item_count: count, message }).eq('source', key)
      },
    })
    results[src.key] = { status: out.status, count: out.count }
  }
  return reply(200, { ok: true, results })
})
