import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Eye, EyeOff, Loader2, Plus, Trash2 } from 'lucide-react'
import { Card, Segmented } from '../components/ui'
import { supabase } from '../lib/supabase'
import { useAuth } from '../state/auth'
import { todayYmd } from '../lib/ceu'
import {
  FORMAT_LABEL,
  applyFilter,
  hoursText,
  isSafeHttpsUrl,
  prefillFrom,
  upcoming,
  validateManual,
  whenLabel,
  type ManualInput,
  type OppFilter,
  type OppFormat,
  type Opportunity,
} from '../lib/opportunities'

interface SourceStatus {
  source: 'aspen'
  enabled: boolean
  last_run_at: string | null
  last_status: string | null
  item_count: number | null
  message: string | null
}

const SOURCE_NAME: Record<SourceStatus['source'], string> = { aspen: 'ASPEN webinars' }

const INPUT =
  'h-12 w-full rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none'
const PRIMARY =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 text-[17px] font-bold text-white hover:bg-sage-700 active:bg-sage-800 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-wood-200 bg-white px-5 text-[15px] font-bold text-wood-700 hover:bg-wood-100'
const SMALL = 'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-wood-200 bg-white px-4 text-[15px] font-bold text-wood-700 hover:bg-wood-100'
const PILL = 'rounded-full bg-sage-50 px-2.5 py-0.5 text-sm font-bold text-sage-800'

function Errors({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <ul role="alert" className="list-disc space-y-1 rounded-xl bg-rose-soft p-3 pl-7 text-rose-ink">
      {items.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  )
}

function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[15px] font-bold text-ink">
      {children}
    </label>
  )
}

export default function OpportunitiesPage() {
  const { role } = useAuth()
  const isAdmin = role === 'admin'
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [items, setItems] = useState<Opportunity[]>([])
  const [sources, setSources] = useState<SourceStatus[]>([])
  const [filter, setFilter] = useState<OppFilter>('all')
  const [adminError, setAdminError] = useState('')

  const load = useCallback(async () => {
    if (!supabase) {
      setStatus('error')
      return
    }
    const [o, s] = await Promise.all([supabase.from('ceu_opportunities').select('*'), supabase.from('ceu_source_status').select('*')])
    if (o.error || s.error) {
      setStatus('error')
      return
    }
    setItems(((o.data as Opportunity[] | null) ?? []).map((x) => ({ ...x, hours: x.hours == null ? null : Number(x.hours) })))
    setSources((s.data as SourceStatus[] | null) ?? [])
    setStatus('ready')
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const today = todayYmd()
  const shown = useMemo(() => applyFilter(upcoming(items, today), filter), [items, filter, today])
  const hidden = useMemo(() => items.filter((x) => x.hidden), [items])
  const enabledSources = sources.filter((s) => s.enabled && s.last_run_at)

  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    setAdminError('')
    const res = await action()
    if (res.error) setAdminError('That didn’t save. Please try again.')
    await load()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link to="/ceu" className="mb-2 inline-flex items-center gap-1.5 text-[15px] font-bold text-sage-700">
          <ArrowLeft size={18} aria-hidden="true" /> CEU log
        </Link>
        <h1 className="text-[32px] font-semibold">CEU opportunities</h1>
        <p className="mt-1 text-ink-soft">
          Upcoming events that may earn CEUs, gathered so you don't have to go looking.
        </p>
        <p
          role="note"
          className="mt-3 rounded-2xl border border-sage-200 bg-sage-50 px-4 py-3 text-[15px] text-ink"
        >
          <strong>Please note:</strong> New Leaf does not guarantee that any of these earn CEUs. Hours are what the provider lists. Always follow up with the provider to confirm CDR credit before you sign up.
        </p>
      </div>

      <Segmented
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'free', label: 'Free' },
          { value: 'ethics', label: 'Ethics' },
          { value: 'live', label: 'Live' },
          { value: 'on-demand', label: 'On demand' },
        ]}
      />

      {status === 'loading' && (
        <p className="flex items-center gap-2 text-ink-soft">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Loading…
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="rounded-xl bg-rose-soft p-4 text-rose-ink">
          We couldn’t load the opportunities. If this is new, the site owner may still need to run the opportunities database script in Supabase.
        </p>
      )}

      {status === 'ready' && (
        <section className="space-y-3" aria-label="Upcoming opportunities">
          {shown.length === 0 ? (
            <Card>
              <p className="text-ink-soft">{items.length === 0 ? 'Nothing listed yet.' : 'Nothing matches that filter right now.'}</p>
            </Card>
          ) : (
            shown.map((o) => <OpportunityCard key={o.id} o={o} isAdmin={isAdmin} onAdmin={run} />)
          )}
        </section>
      )}

      {status === 'ready' && enabledSources.length > 0 && (
        <p className="text-sm text-ink-soft">
          Automatic sources, last checked:{' '}
          {enabledSources.map((s) => `${SOURCE_NAME[s.source]} ${new Date(s.last_run_at!).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`).join(', ')}.
        </p>
      )}

      {isAdmin && status === 'ready' && (
        <>
          {adminError && (
            <p role="alert" className="rounded-xl bg-rose-soft p-3 text-rose-ink">
              {adminError}
            </p>
          )}
          <AddForm onAdded={load} />
          <SourcesCard sources={sources} onToggle={(s) => run(() => supabase!.from('ceu_source_status').update({ enabled: !s.enabled }).eq('source', s.source))} />
          {hidden.length > 0 && (
            <section className="space-y-3" aria-label="Hidden opportunities">
              <h2 className="text-[22px] font-semibold text-wood-700">Hidden from members</h2>
              {hidden.map((o) => (
                <OpportunityCard key={o.id} o={o} isAdmin onAdmin={run} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function OpportunityCard({ o, isAdmin, onAdmin }: { o: Opportunity; isAdmin: boolean; onAdmin: (a: () => PromiseLike<{ error: unknown }>) => Promise<void> }) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const safe = isSafeHttpsUrl(o.url)
  const hours = hoursText(o.hours)

  return (
    <Card className={o.hidden ? 'opacity-70' : ''}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={PILL}>{whenLabel(o)}</span>
        <span className="rounded-full bg-cream px-2.5 py-0.5 text-sm font-bold text-wood-700">{FORMAT_LABEL[o.format]}</span>
        {o.is_free === true && <span className={PILL}>Free</span>}
        {o.is_ethics && <span className={PILL}>Ethics</span>}
        {hours && <span className="text-sm text-ink-soft">{hours}</span>}
      </div>
      <h2 className="mt-2 text-[20px] font-semibold leading-snug text-ink">{o.title}</h2>
      <p className="text-[15px] text-ink-soft">{o.provider}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {safe && (
          <a href={o.url} target="_blank" rel="noopener noreferrer" className={SECONDARY}>
            <ExternalLink size={18} aria-hidden="true" /> Open on {o.provider}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        <button type="button" className={SMALL} onClick={() => navigate('/ceu', { state: { prefill: prefillFrom(o) } })}>
          <Plus size={18} aria-hidden="true" /> Log this
        </button>
        {isAdmin && (
          <>
            <button type="button" className={SMALL} onClick={() => void onAdmin(() => supabase!.from('ceu_opportunities').update({ hidden: !o.hidden }).eq('id', o.id))}>
              {o.hidden ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />} {o.hidden ? 'Show' : 'Hide'}
            </button>
            {!confirming ? (
              <button type="button" className={SMALL} onClick={() => setConfirming(true)}>
                <Trash2 size={18} aria-hidden="true" /> Delete
              </button>
            ) : (
              <>
                <button type="button" className="inline-flex h-11 items-center justify-center rounded-xl bg-rose-ink px-4 text-[15px] font-bold text-white" onClick={() => void onAdmin(() => supabase!.from('ceu_opportunities').delete().eq('id', o.id))}>
                  Confirm delete
                </button>
                <button type="button" className={SMALL} onClick={() => setConfirming(false)}>
                  Keep
                </button>
              </>
            )}
          </>
        )}
      </div>
      {o.source === 'aspen' && isAdmin && <p className="mt-2 text-sm text-ink-soft">Added automatically from ASPEN’s webinar page.</p>}
    </Card>
  )
}

// ---------------------------------------------------------------------------
function AddForm({ onAdded }: { onAdded: () => void | Promise<void> }) {
  const empty: ManualInput = { title: '', provider: '', url: '', startsOn: '', endsOn: '', hours: '', format: 'unknown', isFree: null, isEthics: false }
  const [f, setF] = useState<ManualInput>(empty)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof ManualInput>(k: K, v: ManualInput[K]) => setF((p) => ({ ...p, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !supabase) return
    const check = validateManual(f)
    if (!check.ok) return setErrors(check.errors)
    setErrors([])
    setBusy(true)
    const res = await supabase.from('ceu_opportunities').insert(check.value)
    setBusy(false)
    if (res.error) return setErrors([res.error.code === '23505' ? 'That link is already listed.' : 'We couldn’t save that right now. Please try again.'])
    setF(empty)
    await onAdded()
  }

  return (
    <Card title="Add an opportunity (admin)">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <Label htmlFor="opp-title">Title</Label>
          <input id="opp-title" type="text" maxLength={200} value={f.title} onChange={(e) => set('title', e.target.value)} className={INPUT} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="opp-provider">Who is offering it</Label>
            <input id="opp-provider" type="text" maxLength={100} value={f.provider} onChange={(e) => set('provider', e.target.value)} className={INPUT} placeholder="e.g. TAND" />
          </div>
          <div>
            <Label htmlFor="opp-url">Link</Label>
            <input id="opp-url" type="url" inputMode="url" maxLength={500} value={f.url} onChange={(e) => set('url', e.target.value)} className={INPUT} placeholder="https://…" />
          </div>
          <div>
            <Label htmlFor="opp-start">Starts (optional)</Label>
            <input id="opp-start" type="date" value={f.startsOn} onChange={(e) => set('startsOn', e.target.value)} className={INPUT} />
          </div>
          <div>
            <Label htmlFor="opp-end">Ends (optional)</Label>
            <input id="opp-end" type="date" value={f.endsOn} onChange={(e) => set('endsOn', e.target.value)} className={INPUT} />
          </div>
          <div>
            <Label htmlFor="opp-hours">Hours listed (optional)</Label>
            <input id="opp-hours" type="number" inputMode="decimal" step="0.25" min="0" max="200" value={f.hours} onChange={(e) => set('hours', e.target.value)} className={INPUT} />
          </div>
          <div>
            <Label htmlFor="opp-format">Format</Label>
            <select id="opp-format" value={f.format} onChange={(e) => set('format', e.target.value as OppFormat)} className={INPUT}>
              {(Object.keys(FORMAT_LABEL) as OppFormat[]).map((k) => (
                <option key={k} value={k}>
                  {FORMAT_LABEL[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-wood-100 bg-cream px-4 py-2">
            <input type="checkbox" checked={f.isFree === true} onChange={(e) => set('isFree', e.target.checked ? true : null)} className="h-6 w-6 accent-[var(--color-sage-600)]" />
            <span className="text-[15px] font-bold text-ink">Free</span>
          </label>
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-wood-100 bg-cream px-4 py-2">
            <input type="checkbox" checked={f.isEthics} onChange={(e) => set('isEthics', e.target.checked)} className="h-6 w-6 accent-[var(--color-sage-600)]" />
            <span className="text-[15px] font-bold text-ink">Ethics or health equity</span>
          </label>
        </div>
        <Errors items={errors} />
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />} Add opportunity
        </button>
      </form>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function SourcesCard({ sources, onToggle }: { sources: SourceStatus[]; onToggle: (s: SourceStatus) => Promise<void> }) {
  return (
    <Card title="Automatic sources (admin)">
      <p className="mb-3 text-[15px] text-ink-soft">
        A daily helper can read a source’s public page and list the events it finds. It reads at most one page per source per day, follows each site’s robots.txt, keeps only title, dates, hours and a link, and every source starts off.
      </p>
      <ul className="space-y-3">
        {sources.map((s) => (
          <li key={s.source} className="rounded-xl border border-wood-100 bg-cream p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-ink">{SOURCE_NAME[s.source]}</div>
                <div className="text-sm text-ink-soft">
                  {s.enabled ? 'On' : 'Off'}
                  {s.last_run_at ? ` · last checked ${new Date(s.last_run_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}
                  {s.message ? ` · ${s.message}` : ''}
                </div>
              </div>
              <button type="button" className={SMALL} onClick={() => void onToggle(s)} aria-pressed={s.enabled}>
                {s.enabled ? 'Switch off' : 'Switch on'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
