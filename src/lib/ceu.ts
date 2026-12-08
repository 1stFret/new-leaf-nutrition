// Pure CEU tracker logic: validation and the progress summary. No storage, no network.
import { CDR_REQUIREMENTS, type CdrCredential } from './clinicalData'

/** Dates are plain 'YYYY-MM-DD' strings throughout, so time zones can't shift them. */
export type Ymd = string

export function parseYmd(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = Date.UTC(y, mo - 1, d)
  const back = new Date(t)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null
  return t
}

export function daysBetween(from: Ymd, to: Ymd): number | null {
  const a = parseYmd(from)
  const b = parseYmd(to)
  if (a == null || b == null) return null
  return Math.round((b - a) / 86_400_000)
}

export function todayYmd(now: Date = new Date()): Ymd {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** "Jun 1, 2031" without any time-zone drift. */
export function formatYmd(s: Ymd): string {
  const t = parseYmd(s)
  if (t == null) return s
  return new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

const cleanText = (raw: string) => raw.trim().replace(/\s+/g, ' ')
const hundredths = (h: number) => Math.round(h * 100)
const round2 = (n: number) => hundredths(n) / 100

// ---------------------------------------------------------------------------
// Cycle setup
// ---------------------------------------------------------------------------
export interface CycleInput {
  credential: string
  start: string
  end: string
  requiredHours: string
  ethicsHours: string
}
export interface CycleValue {
  credential: CdrCredential
  cycle_start: Ymd
  cycle_end: Ymd
  required_hours: number
  required_ethics_hours: number
}
export type CycleCheck = { ok: true; value: CycleValue } | { ok: false; errors: string[] }

export function defaultsFor(credential: CdrCredential): { requiredHours: string; ethicsHours: string } {
  const d = CDR_REQUIREMENTS[credential]
  return { requiredHours: String(d.totalHours), ethicsHours: String(d.ethicsHours) }
}

export function validateCycle(input: CycleInput): CycleCheck {
  const errors: string[] = []
  const credential = input.credential === 'RD' || input.credential === 'DTR' ? input.credential : null
  if (!credential) errors.push('Please choose your credential.')

  const s = parseYmd(input.start)
  const e = parseYmd(input.end)
  if (s == null) errors.push('Please enter the date your cycle started.')
  if (e == null) errors.push('Please enter the date your cycle ends.')
  if (s != null && e != null) {
    if (e <= s) errors.push('The end date must be after the start date.')
    else if (e - s > 10 * 366 * 86_400_000) errors.push('That cycle looks longer than ten years. Please check the dates.')
  }

  const total = Number(input.requiredHours)
  const ethics = Number(input.ethicsHours)
  if (input.requiredHours.trim() === '' || !Number.isFinite(total) || total < 1 || total > 500) errors.push('Hours required must be between 1 and 500.')
  if (input.ethicsHours.trim() === '' || !Number.isFinite(ethics) || ethics < 0 || ethics > 500) errors.push('Ethics hours required must be between 0 and 500.')
  if (Number.isFinite(total) && Number.isFinite(ethics) && ethics > total) errors.push('Ethics hours can’t be more than the total hours.')

  if (errors.length > 0 || !credential) return { ok: false, errors }
  return {
    ok: true,
    value: { credential, cycle_start: input.start, cycle_end: input.end, required_hours: round2(total), required_ethics_hours: round2(ethics) },
  }
}

// ---------------------------------------------------------------------------
// CEU entries
// ---------------------------------------------------------------------------
export interface EntryInput {
  title: string
  provider: string
  completedOn: string
  hours: string
  isEthics: boolean
}
export interface EntryValue {
  title: string
  provider: string
  completed_on: Ymd
  hours: number
  is_ethics: boolean
}
export type EntryCheck = { ok: true; value: EntryValue } | { ok: false; errors: string[] }

export function validateEntry(input: EntryInput): EntryCheck {
  const errors: string[] = []
  const title = cleanText(input.title)
  const provider = cleanText(input.provider)
  if (title.length < 1) errors.push('Please enter a title.')
  else if (title.length > 150) errors.push('Please keep the title to 150 characters or fewer.')
  if (provider.length < 1) errors.push('Please enter the provider.')
  else if (provider.length > 100) errors.push('Please keep the provider to 100 characters or fewer.')
  if (parseYmd(input.completedOn) == null) errors.push('Please enter the date you completed it.')
  const hours = Number(input.hours)
  if (input.hours.trim() === '' || !Number.isFinite(hours) || hours <= 0) errors.push('Hours must be more than 0.')
  else if (hours > 100) errors.push('Hours must be 100 or fewer for one entry.')

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, value: { title, provider, completed_on: input.completedOn, hours: round2(hours), is_ethics: input.isEthics } }
}

// ---------------------------------------------------------------------------
// Progress summary
// ---------------------------------------------------------------------------
export interface CeuCycle {
  cycleStart: Ymd
  cycleEnd: Ymd
  requiredHours: number
  requiredEthicsHours: number
}
export interface CeuEntryLike {
  completedOn: Ymd
  hours: number
  isEthics: boolean
}
export interface CeuSummary {
  earnedHours: number
  remainingHours: number
  percent: number
  ethicsEarnedHours: number
  ethicsRemainingHours: number
  ethicsMet: boolean
  /** Whole days from today to the cycle end. Negative once the cycle is over. */
  daysLeft: number
  cycleOver: boolean
  complete: boolean
  countedEntries: number
  /** Entries dated outside the cycle. They are listed but not counted. */
  outsideCycleEntries: number
}

export const inCycle = (completedOn: Ymd, c: Pick<CeuCycle, 'cycleStart' | 'cycleEnd'>) => completedOn >= c.cycleStart && completedOn <= c.cycleEnd

/** Hours are added in hundredths so 0.1 + 0.2 is exactly 0.3. Start and end dates both count. */
export function summarize(cycle: CeuCycle, entries: CeuEntryLike[], today: Ymd): CeuSummary {
  let total = 0
  let ethics = 0
  let counted = 0
  let outside = 0
  for (const e of entries) {
    if (!inCycle(e.completedOn, cycle)) {
      outside++
      continue
    }
    counted++
    total += hundredths(e.hours)
    if (e.isEthics) ethics += hundredths(e.hours)
  }
  const earned = total / 100
  const ethicsEarned = ethics / 100
  const remaining = Math.max(0, round2(cycle.requiredHours - earned))
  const ethicsRemaining = Math.max(0, round2(cycle.requiredEthicsHours - ethicsEarned))
  const ethicsMet = ethicsEarned >= cycle.requiredEthicsHours
  const daysLeft = daysBetween(today, cycle.cycleEnd) ?? 0
  return {
    earnedHours: earned,
    remainingHours: remaining,
    percent: Math.min(100, Math.round((earned / cycle.requiredHours) * 1000) / 10),
    ethicsEarnedHours: ethicsEarned,
    ethicsRemainingHours: ethicsRemaining,
    ethicsMet,
    daysLeft,
    cycleOver: daysLeft < 0,
    complete: earned >= cycle.requiredHours && ethicsMet,
    countedEntries: counted,
    outsideCycleEntries: outside,
  }
}

/** "1 hour" / "1.5 hours" / "75 hours". Trailing zeros dropped. */
export function hoursLabel(h: number): string {
  const n = round2(h)
  return `${n} ${n === 1 ? 'hour' : 'hours'}`
}
