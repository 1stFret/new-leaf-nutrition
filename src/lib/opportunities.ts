// Pure helpers for the CEU opportunities feed. These are PUBLIC listings (title, provider, date, link),
// never member data. Nothing here touches the network or storage.

import { formatYmd, parseYmd, type Ymd } from './ceu'

export type OppFormat = 'live' | 'on-demand' | 'course' | 'series' | 'unknown'
export type OppFilter = 'all' | 'free' | 'ethics' | 'live' | 'on-demand'

export interface Opportunity {
  id: string
  source: 'manual' | 'aspen'
  title: string
  provider: string
  url: string
  starts_on: string | null
  ends_on: string | null
  hours: number | null
  format: OppFormat
  is_free: boolean | null
  is_ethics: boolean
  hidden: boolean
}

export const FORMAT_LABEL: Record<OppFormat, string> = {
  live: 'Live',
  'on-demand': 'On demand',
  course: 'Course',
  series: 'Series',
  unknown: 'Format not listed',
}

/** Only plain https links, with no embedded login, are ever shown as links. */
export function isSafeHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.username && !u.password && value.length <= 500 && !/\s/.test(value)
  } catch {
    return false
  }
}

/** Not over yet (by end date, else start date) or undated "anytime" items; soonest first, undated last. */
export function upcoming(list: Opportunity[], today: Ymd): Opportunity[] {
  return list
    .filter((o) => {
      if (o.hidden || !isSafeHttpsUrl(o.url)) return false // never list something we couldn't safely link to
      const last = o.ends_on ?? o.starts_on
      return last === null || last >= today
    })
    .slice()
    .sort((a, b) => {
      if (a.starts_on && b.starts_on) return a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : a.title.localeCompare(b.title)
      if (a.starts_on) return -1
      if (b.starts_on) return 1
      return a.title.localeCompare(b.title)
    })
}

export function applyFilter(list: Opportunity[], filter: OppFilter): Opportunity[] {
  switch (filter) {
    case 'free':
      return list.filter((o) => o.is_free === true)
    case 'ethics':
      return list.filter((o) => o.is_ethics)
    case 'live':
      return list.filter((o) => o.format === 'live')
    case 'on-demand':
      return list.filter((o) => o.format === 'on-demand')
    default:
      return list
  }
}

export function whenLabel(o: Pick<Opportunity, 'starts_on' | 'ends_on'>): string {
  if (!o.starts_on) return 'Anytime'
  if (o.ends_on && o.ends_on !== o.starts_on) return `${formatYmd(o.starts_on)} to ${formatYmd(o.ends_on)}`
  return formatYmd(o.starts_on)
}

export function hoursText(h: number | null): string | null {
  if (h == null) return null
  return `${Number.isInteger(h) ? h.toFixed(1) : String(h)} hr listed`
}

export interface ManualInput {
  title: string
  provider: string
  url: string
  startsOn: string
  endsOn: string
  hours: string
  format: OppFormat
  isFree: boolean | null
  isEthics: boolean
}

export interface ManualValue {
  title: string
  provider: string
  url: string
  starts_on: string | null
  ends_on: string | null
  hours: number | null
  format: OppFormat
  is_free: boolean | null
  is_ethics: boolean
}

export type ManualCheck = { ok: true; value: ManualValue } | { ok: false; errors: string[] }

export function validateManual(input: ManualInput): ManualCheck {
  const errors: string[] = []
  const title = input.title.replace(/\s+/g, ' ').trim()
  const provider = input.provider.replace(/\s+/g, ' ').trim()
  const url = input.url.trim()
  if (!title) errors.push('Add a title.')
  else if (title.length > 200) errors.push('Keep the title under 200 characters.')
  if (!provider) errors.push('Add who is offering it.')
  else if (provider.length > 100) errors.push('Keep the provider under 100 characters.')
  if (!url) errors.push('Add the link.')
  else if (!isSafeHttpsUrl(url)) errors.push('The link must start with https://')

  const startsOn = input.startsOn.trim()
  const endsOn = input.endsOn.trim()
  if (startsOn && parseYmd(startsOn) === null) errors.push('The start date isn’t a real date.')
  if (endsOn && parseYmd(endsOn) === null) errors.push('The end date isn’t a real date.')
  if (endsOn && !startsOn) errors.push('Add a start date, or clear the end date.')
  if (startsOn && endsOn && parseYmd(startsOn) !== null && parseYmd(endsOn) !== null && endsOn < startsOn) errors.push('The end date is before the start date.')

  let hours: number | null = null
  if (input.hours.trim() !== '') {
    const n = Number(input.hours)
    if (!Number.isFinite(n) || n < 0 || n > 200) errors.push('Hours must be a number from 0 to 200.')
    else hours = Math.round(n * 100) / 100
  }

  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { title, provider, url, starts_on: startsOn || null, ends_on: endsOn || null, hours, format: input.format, is_free: input.isFree, is_ethics: input.isEthics } }
}

/** What "Log this" carries to the Add a CEU form. The member still picks the date and confirms the hours. */
export interface LogPrefill {
  title: string
  provider: string
  hours: string
  isEthics: boolean
}

export const prefillFrom = (o: Pick<Opportunity, 'title' | 'provider' | 'hours' | 'is_ethics'>): LogPrefill => ({
  title: o.title.slice(0, 150),
  provider: o.provider.slice(0, 100),
  hours: o.hours != null && o.hours > 0 && o.hours <= 100 ? String(o.hours) : '',
  isEthics: o.is_ethics,
})
