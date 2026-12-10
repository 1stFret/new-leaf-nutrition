// Rules for one automatic CEU source. Pure: every outside action is passed in, so it can be tested.
//
// Good-neighbour rules, in order:
//   1. Only runs if the admin switched that source ON.
//   2. Runs at most once every 20 hours per source, no matter who calls it.
//   3. Reads robots.txt first. If it disallows the page, or can't be read, we stop.
//   4. Fetches exactly ONE page per source per run, identifying itself with a contact address.
//   5. Keeps only bare facts (title, dates, hours, link). Never descriptions. Links go back to the source.
//   6. If the page yields nothing, we change nothing and report it. We never guess.

import { robotsDecision } from './robots.ts'
import type { OppFormat, ParsedOpportunity } from './aspen.ts'

export const BOT_NAME = 'NewLeafNutritionBot'
export const MIN_HOURS_BETWEEN_RUNS = 20
export const MAX_ITEMS_PER_RUN = 60
export const KEEP_PAST_DAYS = 30

export const userAgentFor = (contact: string) => `${BOT_NAME}/1.0 (+${contact})`

export interface SourceDef {
  key: 'aspen'
  hosts: string[]
  pageUrl: string
  parse: (html: string) => ParsedOpportunity[]
}

export interface CleanRow {
  source: SourceDef['key']
  title: string
  provider: string
  url: string
  starts_on: string | null
  ends_on: string | null
  hours: number | null
  format: OppFormat
  last_seen_at: string
}

export type RunStatus = 'ok' | 'no_items' | 'error' | 'blocked' | 'disabled' | 'skipped'

export interface FetchResult {
  ok: boolean
  status: number
  text: string
}

export interface RunDeps {
  now: Date
  contact: string
  getStatus: (key: string) => Promise<{ enabled: boolean; last_run_at: string | null } | null>
  fetchText: (url: string, hosts: string[]) => Promise<FetchResult>
  upsertRows: (rows: CleanRow[]) => Promise<boolean>
  deleteOld: (key: string, cutoffYmd: string) => Promise<void>
  saveStatus: (key: string, status: RunStatus, count: number | null, message: string) => Promise<void>
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
const FORMATS: OppFormat[] = ['live', 'on-demand', 'course', 'series', 'unknown']

export const ymdOf = (d: Date) => d.toISOString().slice(0, 10)
export const addDaysYmd = (d: Date, days: number) => ymdOf(new Date(d.getTime() + days * 86_400_000))

/** Constant-time string compare, so a wrong secret leaks nothing through timing. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

/** Returns a safe row, or null if anything about the item looks wrong or it is already over. */
export function cleanItem(item: ParsedOpportunity, src: SourceDef, today: string, nowIso: string): CleanRow | null {
  const title = item.title.replace(/\s+/g, ' ').trim()
  const provider = item.provider.trim()
  if (title.length < 1 || title.length > 200 || provider.length < 1 || provider.length > 100) return null

  let u: URL
  try {
    u = new URL(item.url)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || !src.hosts.includes(u.hostname) || u.toString().length > 500 || /\s/.test(u.toString())) return null

  const startsOn = item.startsOn && YMD.test(item.startsOn) ? item.startsOn : null
  const endsOn = item.endsOn && YMD.test(item.endsOn) ? item.endsOn : null
  if (!startsOn) return null
  if (endsOn && endsOn < startsOn) return null
  if ((endsOn ?? startsOn) < today) return null // already over

  const hours = item.hours == null ? null : item.hours
  if (hours != null && !(hours >= 0 && hours <= 200)) return null
  const format = FORMATS.includes(item.format) ? item.format : 'unknown'

  return { source: src.key, title, provider, url: u.toString(), starts_on: startsOn, ends_on: endsOn, hours, format, last_seen_at: nowIso }
}

export async function runSource(src: SourceDef, deps: RunDeps): Promise<{ status: RunStatus; count: number | null; message: string }> {
  const done = async (status: RunStatus, count: number | null, message: string, record = true) => {
    if (record) await deps.saveStatus(src.key, status, count, message.slice(0, 200))
    return { status, count, message }
  }

  const st = await deps.getStatus(src.key)
  if (!st || !st.enabled) return done('disabled', null, 'Switched off.', false)

  if (st.last_run_at) {
    const hoursSince = (deps.now.getTime() - new Date(st.last_run_at).getTime()) / 3_600_000
    if (hoursSince < MIN_HOURS_BETWEEN_RUNS) return done('skipped', null, 'Ran recently; not asking the site again yet.', false)
  }

  const page = new URL(src.pageUrl)
  const robots = await deps.fetchText(`${page.origin}/robots.txt`, src.hosts)
  const decision = robotsDecision(robots.status, robots.text, BOT_NAME, page.pathname + page.search)
  if (!decision.allowed) return done('blocked', null, `Not fetched: ${decision.reason}.`)

  const res = await deps.fetchText(src.pageUrl, src.hosts)
  if (!res.ok) return done('error', null, `The page could not be read (status ${res.status}).`)

  let parsed: ParsedOpportunity[]
  try {
    parsed = src.parse(res.text)
  } catch {
    return done('error', null, 'The page could not be understood.')
  }

  const today = ymdOf(deps.now)
  const nowIso = deps.now.toISOString()
  const seen = new Set<string>()
  const rows: CleanRow[] = []
  for (const item of parsed) {
    const row = cleanItem(item, src, today, nowIso)
    if (!row || seen.has(row.url)) continue
    seen.add(row.url)
    rows.push(row)
    if (rows.length >= MAX_ITEMS_PER_RUN) break
  }

  if (rows.length === 0) return done('no_items', 0, 'No dated events found. The page layout may have changed.')

  if (!(await deps.upsertRows(rows))) return done('error', null, 'Could not save the events.')
  await deps.deleteOld(src.key, addDaysYmd(deps.now, -KEEP_PAST_DAYS))
  return done('ok', rows.length, `Found ${rows.length} upcoming event${rows.length === 1 ? '' : 's'}.`)
}
