// Reads ASPEN's public webinar list page and keeps ONLY bare facts: title, dates, CE hours, format, link.
// It never copies descriptions or other page text. Pure: gets HTML in, gives plain items out.
// If the page layout changes, this returns an empty list (it never guesses).

export type OppFormat = 'live' | 'on-demand' | 'course' | 'series' | 'unknown'

export interface ParsedOpportunity {
  title: string
  provider: string
  url: string
  startsOn: string | null
  endsOn: string | null
  hours: number | null
  format: OppFormat
}

export const ASPEN_PAGE_URL = 'https://nutritioncare.org/education/webinars/'
export const ASPEN_HOSTS = ['nutritioncare.org', 'www.nutritioncare.org']

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' }

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
}

const clean = (s: string) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

/** "12.16.2026" → "2026-12-16", or null if it isn't a real date. */
export function mdyToYmd(s: string): string | null {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s)
  if (!m) return null
  const [mo, d, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function formatFrom(classes: string): OppFormat {
  if (/\blive-webinar\b/.test(classes)) return 'live'
  if (/\bon-demand\b/.test(classes)) return 'on-demand'
  if (/\bhybrid-course\b|\bcourse\b/.test(classes)) return 'course'
  if (/\bwebinar-series\b/.test(classes)) return 'series'
  return 'unknown'
}

export function parseAspenWebinars(html: string, baseUrl: string = ASPEN_PAGE_URL): ParsedOpportunity[] {
  const out: ParsedOpportunity[] = []
  const startTag = /<a\b[^>]*\bclass="[^"]*\bresource-card\b[^"]*"[^>]*>/g
  let m: RegExpExecArray | null
  while ((m = startTag.exec(html))) {
    const tag = m[0]
    const end = html.indexOf('</a>', m.index)
    if (end < 0) continue
    const block = html.slice(m.index, end)

    const href = /\bhref="([^"]+)"/.exec(tag)?.[1]
    const classes = /\bclass="([^"]*)"/.exec(tag)?.[1] ?? ''
    const title = /<div[^>]*\bclass="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(block)?.[1]
    const pub = /<span[^>]*\bclass="[^"]*\bpub-date\b[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(block)?.[1]
    const ce = /<div[^>]*\bclass="[^"]*\blabel ce\b[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(block)?.[1]
    if (!href || !title || !pub) continue // no real date (placeholder cards) → skip

    let url: string
    try {
      url = new URL(decode(href), baseUrl).toString()
    } catch {
      continue
    }

    const dates = clean(pub).match(/\d{1,2}\.\d{1,2}\.\d{4}/g) ?? []
    const startsOn = dates[0] ? mdyToYmd(dates[0]) : null
    const endsOn = dates[1] ? mdyToYmd(dates[1]) : null
    if (!startsOn) continue

    const hoursMatch = ce ? /(\d+(?:\.\d+)?)\s*CE/i.exec(clean(ce)) : null
    out.push({
      title: clean(title),
      provider: 'ASPEN',
      url,
      startsOn,
      endsOn: endsOn && endsOn >= startsOn ? endsOn : null,
      hours: hoursMatch ? Number(hoursMatch[1]) : null,
      format: formatFrom(classes),
    })
  }
  return out
}
