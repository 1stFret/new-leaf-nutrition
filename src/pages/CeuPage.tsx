import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Loader2, Pencil, Search, Trash2 } from 'lucide-react'
import { Card, NumberField, Segmented } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { LogPrefill } from '../lib/opportunities'
import { CDR_REQUIREMENTS, type CdrCredential } from '../lib/clinicalData'
import {
  defaultsFor,
  formatYmd,
  hoursLabel,
  inCycle,
  summarize,
  todayYmd,
  validateCycle,
  validateEntry,
  type CeuCycle,
} from '../lib/ceu'

interface CycleRow {
  user_id: string
  credential: CdrCredential
  cycle_start: string
  cycle_end: string
  required_hours: number | string
  required_ethics_hours: number | string
}
interface EntryRow {
  id: string
  title: string
  provider: string
  completed_on: string
  hours: number | string
  is_ethics: boolean
}

const INPUT =
  'h-12 w-full rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none'
const PRIMARY =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 text-[17px] font-bold text-white hover:bg-sage-700 active:bg-sage-800 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-wood-200 bg-white px-5 text-[15px] font-bold text-wood-700 hover:bg-wood-100'

/** The "Log this" hand-off from the opportunities page: title, provider, hours, ethics only. */
function readPrefill(state: unknown): LogPrefill | null {
  const p = (state as { prefill?: Partial<LogPrefill> } | null)?.prefill
  if (!p || typeof p.title !== 'string' || typeof p.provider !== 'string' || typeof p.hours !== 'string' || typeof p.isEthics !== 'boolean') return null
  return { title: p.title.slice(0, 150), provider: p.provider.slice(0, 100), hours: p.hours.slice(0, 8), isEthics: p.isEthics }
}

const toCycle = (c: CycleRow): CeuCycle => ({
  cycleStart: c.cycle_start,
  cycleEnd: c.cycle_end,
  requiredHours: Number(c.required_hours),
  requiredEthicsHours: Number(c.required_ethics_hours),
})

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

export default function CeuPage() {
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [cycle, setCycle] = useState<CycleRow | null>(null)
  const [entries, setEntries] = useState<EntryRow[]>([])
  const [editingCycle, setEditingCycle] = useState(false)
  const [editingEntry, setEditingEntry] = useState<EntryRow | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const [prefill, setPrefill] = useState<LogPrefill | null>(() => readPrefill(location.state))

  // Don't keep the hand-off in the browser's history once we've taken it.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = useCallback(async () => {
    if (!supabase) {
      setStatus('error')
      return
    }
    const [c, e] = await Promise.all([
      supabase.from('ceu_cycles').select('*').maybeSingle(),
      supabase.from('ceu_entries').select('*').order('completed_on', { ascending: false }),
    ])
    if (c.error || e.error) {
      setStatus('error')
      return
    }
    setCycle((c.data as CycleRow | null) ?? null)
    setEntries(((e.data as EntryRow[] | null) ?? []).slice().sort((a, b) => (a.completed_on < b.completed_on ? 1 : a.completed_on > b.completed_on ? -1 : 0)))
    setStatus('ready')
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const summary = useMemo(
    () =>
      cycle
        ? summarize(
            toCycle(cycle),
            entries.map((x) => ({ completedOn: x.completed_on, hours: Number(x.hours), isEthics: x.is_ethics })),
            todayYmd(),
          )
        : null,
    [cycle, entries],
  )

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold">CEU log</h1>
        <p className="mt-1 text-ink-soft">
          Your CDR recertification cycle and the CPEUs you’ve logged. Only you can see this in the app. Please never put patient information in a title.
        </p>
        <Link to="/ceu/opportunities" className="mt-3 inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-wood-200 bg-white px-5 text-[15px] font-bold text-wood-700 hover:bg-wood-100">
          <Search size={18} aria-hidden="true" /> Find CEU opportunities
        </Link>
      </div>

      {status === 'loading' && (
        <p className="flex items-center gap-2 text-ink-soft">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Loading…
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="rounded-xl bg-rose-soft p-4 text-rose-ink">
          We couldn’t load your CEU log. If this is new, the site owner may still need to run the CEU database script in Supabase.
        </p>
      )}

      {status === 'ready' && (!cycle || editingCycle) && (
        <CycleForm
          initial={cycle}
          onCancel={cycle ? () => setEditingCycle(false) : undefined}
          onSaved={async () => {
            setEditingCycle(false)
            await load()
          }}
        />
      )}

      {status === 'ready' && cycle && !editingCycle && summary && (
        <>
          <ProgressCard cycle={cycle} summary={summary} onEdit={() => setEditingCycle(true)} />

          <EntryForm
            key={editingEntry?.id ?? (prefill ? 'prefill' : 'new')}
            initial={editingEntry}
            prefill={editingEntry ? null : prefill}
            onCancel={editingEntry ? () => setEditingEntry(null) : prefill ? () => setPrefill(null) : undefined}
            onSaved={async () => {
              setEditingEntry(null)
              setPrefill(null)
              await load()
            }}
          />

          <section className="space-y-3" aria-label="Logged CEUs">
            <h2 className="text-[22px] font-semibold text-wood-700">Logged CEUs</h2>
            {entries.length === 0 ? (
              <Card>
                <p className="text-ink-soft">Nothing logged yet. Add your first CEU above.</p>
              </Card>
            ) : (
              entries.map((x) => (
                <EntryCard key={x.id} entry={x} outside={!inCycle(x.completed_on, toCycle(cycle))} onEdit={() => setEditingEntry(x)} onChanged={load} />
              ))
            )}
          </section>

          <p className="text-sm text-ink-soft">
            This tracks your CDR cycle only. For any state license requirements, check with the{' '}
            <a className="font-bold text-sage-700 underline" href="https://www.tn.gov/health/licensure/dn.html" target="_blank" rel="noreferrer">
              Tennessee Board of Dietitians and Nutritionist Examiners
            </a>
            .
          </p>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function ProgressCard({ cycle, summary, onEdit }: { cycle: CycleRow; summary: ReturnType<typeof summarize>; onEdit: () => void }) {
  const required = Number(cycle.required_hours)
  const ethicsRequired = Number(cycle.required_ethics_hours)
  return (
    <Card
      title="Your cycle"
      aside={
        <button type="button" onClick={onEdit} className="text-[15px] font-bold text-sage-700 hover:underline">
          Edit cycle
        </button>
      }
    >
      <p className="text-sm text-ink-soft">
        {formatYmd(cycle.cycle_start)} to {formatYmd(cycle.cycle_end)} · {CDR_REQUIREMENTS[cycle.credential].label}
      </p>

      <p className="num mt-3 text-[34px] font-semibold leading-tight text-ink">
        {summary.earnedHours} <span className="text-[20px] font-bold text-ink-soft">of {required} hours</span>
      </p>
      <div
        role="progressbar"
        aria-label="CPEU hours earned"
        aria-valuemin={0}
        aria-valuemax={required}
        aria-valuenow={summary.earnedHours}
        className="mt-2 h-4 overflow-hidden rounded-full bg-sage-100"
      >
        <div className="h-full rounded-full bg-sage-500" style={{ width: `${summary.percent}%` }} />
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-sage-50 p-3">
          <dt className="text-sm font-bold text-ink-soft">Still to go</dt>
          <dd className="num text-xl font-semibold">{hoursLabel(summary.remainingHours)}</dd>
        </div>
        <div className="rounded-xl bg-sage-50 p-3">
          <dt className="text-sm font-bold text-ink-soft">Ethics or health equity</dt>
          <dd className="num text-xl font-semibold">
            {summary.ethicsEarnedHours} of {ethicsRequired} {ethicsRequired === 1 ? 'hour' : 'hours'}
          </dd>
          <dd className={`mt-0.5 flex items-center gap-1 text-sm font-bold ${summary.ethicsMet ? 'text-sage-700' : 'text-amber-ink'}`}>
            {summary.ethicsMet ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
            {summary.ethicsMet ? 'Done' : `${hoursLabel(summary.ethicsRemainingHours)} to go`}
          </dd>
        </div>
        <div className="rounded-xl bg-sage-50 p-3">
          <dt className="text-sm font-bold text-ink-soft">Cycle ends</dt>
          <dd className="num text-xl font-semibold">{summary.cycleOver ? 'Ended' : `${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'}`}</dd>
          <dd className="mt-0.5 text-sm text-ink-soft">{summary.cycleOver ? formatYmd(cycle.cycle_end) : 'left'}</dd>
        </div>
      </dl>

      {summary.complete && <p className="mt-4 rounded-xl bg-sage-50 p-3 font-bold text-sage-800">You’ve met both requirements for this cycle.</p>}
      {summary.outsideCycleEntries > 0 && (
        <p className="mt-3 rounded-xl bg-amber-soft p-3 text-[15px] text-amber-ink">
          {summary.outsideCycleEntries} {summary.outsideCycleEntries === 1 ? 'entry is' : 'entries are'} dated outside this cycle and not counted.
        </p>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------------
function CycleForm({ initial, onSaved, onCancel }: { initial: CycleRow | null; onSaved: () => void | Promise<void>; onCancel?: () => void }) {
  const [credential, setCredential] = useState<CdrCredential>(initial?.credential ?? 'RD')
  const [start, setStart] = useState(initial?.cycle_start ?? '')
  const [end, setEnd] = useState(initial?.cycle_end ?? '')
  const [hours, setHours] = useState(initial ? String(Number(initial.required_hours)) : defaultsFor('RD').requiredHours)
  const [ethics, setEthics] = useState(initial ? String(Number(initial.required_ethics_hours)) : defaultsFor('RD').ethicsHours)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const pickCredential = (c: CdrCredential) => {
    setCredential(c)
    const d = defaultsFor(c)
    setHours(d.requiredHours)
    setEthics(d.ethicsHours)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !supabase) return
    const check = validateCycle({ credential, start, end, requiredHours: hours, ethicsHours: ethics })
    if (!check.ok) return setErrors(check.errors)
    setErrors([])
    setBusy(true)
    const res = initial
      ? await supabase.from('ceu_cycles').update(check.value).eq('user_id', initial.user_id)
      : await supabase.from('ceu_cycles').insert(check.value)
    setBusy(false)
    if (res.error) return setErrors(['We couldn’t save that right now. Please try again.'])
    await onSaved()
  }

  return (
    <Card title={initial ? 'Edit your cycle' : 'Set up your CEU cycle'}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {!initial && (
          <p className="text-ink-soft">
            Enter this once. You can find your cycle dates on the Dashboard of your myCDR account. The hours below are CDR’s published requirements, and you
            can change them.
          </p>
        )}
        <div>
          <div className="mb-1.5 text-[15px] font-bold text-ink">Credential</div>
          <Segmented
            label="Credential"
            value={credential}
            onChange={pickCredential}
            options={(Object.keys(CDR_REQUIREMENTS) as CdrCredential[]).map((k) => ({ value: k, label: CDR_REQUIREMENTS[k].label }))}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cycle-start">Cycle start date</Label>
            <input id="cycle-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className={INPUT} />
          </div>
          <div>
            <Label htmlFor="cycle-end">Cycle end date</Label>
            <input id="cycle-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={INPUT} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Hours required" value={hours} onChange={setHours} unit="hours" step={1} min={1} max={500} decimals={0} />
          <NumberField label="Ethics or health equity hours required" value={ethics} onChange={setEthics} unit="hours" step={1} min={0} max={500} decimals={0} />
        </div>
        <Errors items={errors} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
            {initial ? 'Save changes' : 'Save my cycle'}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className={SECONDARY}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function EntryForm({ initial, prefill, onSaved, onCancel }: { initial: EntryRow | null; prefill?: LogPrefill | null; onSaved: () => void | Promise<void>; onCancel?: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? prefill?.title ?? '')
  const [provider, setProvider] = useState(initial?.provider ?? prefill?.provider ?? '')
  const [date, setDate] = useState(initial?.completed_on ?? '')
  const [hours, setHours] = useState(initial ? String(Number(initial.hours)) : prefill?.hours ?? '')
  const [ethics, setEthics] = useState(initial?.is_ethics ?? prefill?.isEthics ?? false)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !supabase) return
    const check = validateEntry({ title, provider, completedOn: date, hours, isEthics: ethics })
    if (!check.ok) return setErrors(check.errors)
    setErrors([])
    setBusy(true)
    const res = initial
      ? await supabase.from('ceu_entries').update(check.value).eq('id', initial.id)
      : await supabase.from('ceu_entries').insert(check.value)
    setBusy(false)
    if (res.error) return setErrors(['We couldn’t save that right now. Please try again.'])
    if (!initial) {
      setTitle('')
      setProvider('')
      setDate('')
      setHours('')
      setEthics(false)
    }
    await onSaved()
  }

  return (
    <Card title={initial ? 'Edit CEU' : 'Add a CEU'}>
      {prefill && !initial && (
        <p className="mb-4 rounded-xl bg-sage-50 p-3 text-[15px] text-sage-800">
          Filled in from the opportunity you chose. Add it to your log once you’ve completed it: check the hours against your certificate and enter the date you finished.
        </p>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <Label htmlFor="ceu-title">Title</Label>
          <input id="ceu-title" type="text" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT} placeholder="Course or webinar name" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="ceu-provider">Provider</Label>
            <input id="ceu-provider" type="text" maxLength={100} value={provider} onChange={(e) => setProvider(e.target.value)} className={INPUT} placeholder="Who offered it" />
          </div>
          <div>
            <Label htmlFor="ceu-date">Date completed</Label>
            <input id="ceu-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} />
          </div>
        </div>
        <NumberField label="Hours" value={hours} onChange={setHours} unit="hours" step={0.25} min={0.25} max={100} decimals={2} hint="1 CPEU is 1 hour. Quarter hours are fine." />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-wood-100 bg-cream px-4 py-2">
          <input type="checkbox" checked={ethics} onChange={(e) => setEthics(e.target.checked)} className="h-6 w-6 accent-[var(--color-sage-600)]" />
          <span className="text-[15px] font-bold text-ink">Counts as ethics or health equity</span>
        </label>
        <Errors items={errors} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
            {initial ? 'Save changes' : 'Add CEU'}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className={SECONDARY}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function EntryCard({ entry, outside, onEdit, onChanged }: { entry: EntryRow; outside: boolean; onEdit: () => void; onChanged: () => void | Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  const remove = async () => {
    if (!supabase) return
    if (!confirming) {
      setConfirming(true)
      return
    }
    setBusy(true)
    const { error: err } = await supabase.from('ceu_entries').delete().eq('id', entry.id)
    setBusy(false)
    if (err) {
      setError(true)
      setConfirming(false)
      return
    }
    await onChanged()
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg font-bold text-ink">{entry.title}</p>
          <p className="text-ink-soft">{entry.provider}</p>
          <p className="num mt-1 text-sm text-ink-soft">
            {formatYmd(entry.completed_on)} · {hoursLabel(Number(entry.hours))}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {entry.is_ethics && <span className="rounded-full bg-sage-100 px-3 py-1 text-sm font-bold text-sage-800">Ethics / health equity</span>}
          {outside && <span className="rounded-full bg-amber-soft px-3 py-1 text-sm font-bold text-amber-ink">Outside cycle</span>}
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-rose-ink">That couldn’t be deleted. Please try again.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onEdit} className={`${SECONDARY} h-11`}>
          <Pencil size={18} aria-hidden="true" /> Edit
        </button>
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          className={`inline-flex h-11 items-center gap-1.5 rounded-xl border px-4 text-[15px] font-bold disabled:opacity-50 ${
            confirming ? 'border-rose-ink bg-rose-ink text-white' : 'border-rose-soft bg-white text-rose-ink hover:bg-rose-soft'
          }`}
        >
          <Trash2 size={18} aria-hidden="true" /> {confirming ? 'Tap again to delete' : 'Delete'}
        </button>
        {confirming && (
          <button type="button" onClick={() => setConfirming(false)} className={`${SECONDARY} h-11`}>
            Keep it
          </button>
        )}
      </div>
    </Card>
  )
}
