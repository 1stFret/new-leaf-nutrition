import { describe, expect, it, vi, type Mock } from 'vitest'
import { isAllowed, parseRobots, robotsDecision } from '../../supabase/functions/fetch-ceu-opportunities/robots'
import { ASPEN_HOSTS, ASPEN_PAGE_URL, mdyToYmd, parseAspenWebinars, type ParsedOpportunity } from '../../supabase/functions/fetch-ceu-opportunities/aspen'
import { cleanItem, runSource, safeEqual, userAgentFor, type RunDeps, type SourceDef } from '../../supabase/functions/fetch-ceu-opportunities/logic'

// ---- robots.txt -----------------------------------------------------------
// The first group below is the shape of ASPEN's real robots.txt (read 2026-12-09).
const ASPEN_ROBOTS = `User-agent: *
Disallow: /wp-content/uploads/wpo/wpo-plugins-tables-list.json

# START YOAST BLOCK
User-agent: *
Disallow:

Sitemap: https://nutritioncare.org/sitemap_index.xml
`

describe('robots.txt', () => {
  it('allows the ASPEN webinar page under ASPEN’s real rules', () => {
    expect(robotsDecision(200, ASPEN_ROBOTS, 'NewLeafNutritionBot', '/education/webinars/').allowed).toBe(true)
    expect(isAllowed(parseRobots(ASPEN_ROBOTS, 'NewLeafNutritionBot'), '/wp-content/uploads/wpo/wpo-plugins-tables-list.json')).toBe(false)
  })
  it('obeys a Disallow for everyone', () => {
    expect(robotsDecision(200, 'User-agent: *\nDisallow: /', 'NewLeafNutritionBot', '/education/webinars/').allowed).toBe(false)
  })
  it('a group naming us beats the * group', () => {
    const txt = 'User-agent: *\nAllow: /\n\nUser-agent: NewLeafNutritionBot\nDisallow: /education/'
    expect(robotsDecision(200, txt, 'NewLeafNutritionBot', '/education/webinars/').allowed).toBe(false)
    expect(robotsDecision(200, txt, 'NewLeafNutritionBot', '/about/').allowed).toBe(true)
  })
  it('the longest rule wins, and Allow wins a tie', () => {
    const txt = 'User-agent: *\nDisallow: /education/\nAllow: /education/webinars/'
    expect(robotsDecision(200, txt, 'x', '/education/webinars/').allowed).toBe(true)
    expect(robotsDecision(200, txt, 'x', '/education/other/').allowed).toBe(false)
    expect(isAllowed({ allow: ['/a'], disallow: ['/a'] }, '/a')).toBe(true)
  })
  it('supports * and $ patterns', () => {
    expect(isAllowed({ allow: [], disallow: ['/*.pdf$'] }, '/files/x.pdf')).toBe(false)
    expect(isAllowed({ allow: [], disallow: ['/*.pdf$'] }, '/files/x.pdf?download=1')).toBe(true)
  })
  it('no robots.txt (404) means allowed; an unreadable one (5xx) means do not fetch', () => {
    expect(robotsDecision(404, '', 'x', '/p').allowed).toBe(true)
    expect(robotsDecision(500, '', 'x', '/p').allowed).toBe(false)
    expect(robotsDecision(403, '', 'x', '/p').allowed).toBe(false)
  })
})

// ---- ASPEN page parser ----------------------------------------------------
// Cards are shaped like the live page (read 2026-12-09): an <a class="resource-card ..."> with
// a label, title, type and date. Placeholder cards have no real date.
const card = (o: { href: string; cls: string; date: string; ce?: string; title: string; kind: string; pub: string; body?: string }) => `
<a href="${o.href}" class="resource-card ${o.cls}" data-date="${o.date}" data-title="x" data-id="1" data-post-type="webinar" style="display: flex;">
  <div class="resource-header">
    <div class="labels">${o.ce ? `<div class="label ce">\n ${o.ce}\n </div>` : ''}</div>
    <div class="title">
      ${o.title}
    </div>
    <div class="data"><span class="type">${o.kind}</span><span class="pub-date">
      ${o.pub}
    </span></div>
  </div>
  <div class="resource-body"><span class="topics-description"><p>${o.body ?? 'A long description that we must never copy.'}</p></span></div>
  <div class="resource-cta"><span class="cta-text">See Details</span></div>
</a>`

const PAGE = `<html><body><nav><a href="/webinar/menu-link/">Menu link</a></nav><div class="resource-cards">
${card({ href: 'https://nutritioncare.org/webinar/tbi/', cls: 'live-webinar item yd-2026', date: '20261216', ce: '1.0 CE Credit Hrs', title: 'Traumatic Brain Injury Nutrition Care &amp; Recovery', kind: 'Live Webinar', pub: '12.16.2026, 01:00 PM ET' })}
${card({ href: 'https://nutritioncare.org/webinar/nsf/', cls: 'hybrid-course item yd-2027', date: '20270120', ce: '15.5 CE Credit Hrs', title: 'Nutrition Support Fundamentals', kind: 'Hybrid Course', pub: '01.20.2027 – 03.12.2027' })}
${card({ href: 'https://nutritioncare.org/webinar/pn/', cls: 'hybrid-course item yd-1970', date: '2030-12-10', title: 'Parenteral Nutrition (PN) Order Writing', kind: 'Hybrid Course', pub: '' })}
${card({ href: '/webinar/gi/', cls: 'webinar-series item yd-2027', date: '20270301', title: 'GI Nutrition Series', kind: 'Webinar Series', pub: '03.01.2027' })}
</div></body></html>`

describe('parseAspenWebinars', () => {
  const items = parseAspenWebinars(PAGE)

  it('reads real cards and skips placeholder cards that have no date', () => {
    expect(items.map((i) => i.title)).toEqual(['Traumatic Brain Injury Nutrition Care & Recovery', 'Nutrition Support Fundamentals', 'GI Nutrition Series'])
  })
  it('reads dates, ranges, hours and format', () => {
    expect(items[0]).toMatchObject({ startsOn: '2026-12-16', endsOn: null, hours: 1, format: 'live', provider: 'ASPEN' })
    expect(items[1]).toMatchObject({ startsOn: '2027-01-20', endsOn: '2027-03-12', hours: 15.5, format: 'course' })
    expect(items[2]).toMatchObject({ hours: null, format: 'series' })
  })
  it('makes relative links absolute', () => {
    expect(items[2]!.url).toBe('https://nutritioncare.org/webinar/gi/')
  })
  it('keeps only bare facts: no description text is carried', () => {
    expect(JSON.stringify(items)).not.toContain('long description')
    expect(Object.keys(items[0]!).sort()).toEqual(['endsOn', 'format', 'hours', 'provider', 'startsOn', 'title', 'url'])
  })
  it('ignores links outside the cards, and returns nothing if the layout changes', () => {
    expect(items.some((i) => i.url.includes('menu-link'))).toBe(false)
    expect(parseAspenWebinars('<html><div class="new-layout">Webinars</div></html>')).toEqual([])
    expect(parseAspenWebinars('')).toEqual([])
  })
  it('mdyToYmd rejects impossible dates', () => {
    expect(mdyToYmd('12.16.2026')).toBe('2026-12-16')
    expect(mdyToYmd('02.30.2027')).toBeNull()
    expect(mdyToYmd('nonsense')).toBeNull()
  })
})

// ---- cleaning and the run rules ------------------------------------------
const SRC: SourceDef = { key: 'aspen', hosts: ASPEN_HOSTS, pageUrl: ASPEN_PAGE_URL, parse: parseAspenWebinars }
const NOW = new Date('2026-12-10T12:00:00Z')
const base: ParsedOpportunity = { title: 'T', provider: 'ASPEN', url: 'https://nutritioncare.org/webinar/a/', startsOn: '2027-01-01', endsOn: null, hours: 1, format: 'live' }

describe('cleanItem', () => {
  const clean = (o: Partial<ParsedOpportunity> = {}) => cleanItem({ ...base, ...o }, SRC, '2026-12-10', NOW.toISOString())
  it('accepts a good item', () => expect(clean()).toMatchObject({ source: 'aspen', url: base.url, starts_on: '2027-01-01' }))
  it('refuses links to other sites, http, logins, and non-links', () => {
    expect(clean({ url: 'https://evil.example/x' })).toBeNull()
    expect(clean({ url: 'http://nutritioncare.org/x' })).toBeNull()
    expect(clean({ url: 'https://u:p@nutritioncare.org/x' })).toBeNull()
    expect(clean({ url: 'javascript:alert(1)' })).toBeNull()
  })
  it('refuses events that are already over, but keeps ones still running', () => {
    expect(clean({ startsOn: '2026-12-01' })).toBeNull()
    expect(clean({ startsOn: '2026-12-01', endsOn: '2027-01-15' })).not.toBeNull()
  })
  it('refuses bad titles, hours and dates', () => {
    expect(clean({ title: '  ' })).toBeNull()
    expect(clean({ title: 'x'.repeat(201) })).toBeNull()
    expect(clean({ hours: 500 })).toBeNull()
    expect(clean({ startsOn: 'soon' })).toBeNull()
  })
})

describe('safeEqual / userAgentFor', () => {
  it('compares secrets exactly', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
    expect(safeEqual('', '')).toBe(true)
  })
  it('identifies itself with a contact', () => expect(userAgentFor('owner@example.org')).toBe('NewLeafNutritionBot/1.0 (+owner@example.org)'))
})

type Mocked = { [K in 'getStatus' | 'fetchText' | 'upsertRows' | 'deleteOld' | 'saveStatus']: Mock<RunDeps[K]> }

function deps(over: Partial<Mocked> = {}): RunDeps & Mocked {
  return {
    now: NOW,
    contact: 'owner@example.org',
    getStatus: vi.fn<RunDeps['getStatus']>(async () => ({ enabled: true, last_run_at: null })),
    fetchText: vi.fn<RunDeps['fetchText']>(async (url) => (url.endsWith('/robots.txt') ? { ok: true, status: 200, text: ASPEN_ROBOTS } : { ok: true, status: 200, text: PAGE })),
    upsertRows: vi.fn<RunDeps['upsertRows']>(async () => true),
    deleteOld: vi.fn<RunDeps['deleteOld']>(async () => {}),
    saveStatus: vi.fn<RunDeps['saveStatus']>(async () => {}),
    ...over,
  }
}

describe('runSource: good-neighbour rules', () => {
  it('does nothing at all while the source is switched off', async () => {
    const d = deps({ getStatus: vi.fn(async () => ({ enabled: false, last_run_at: null })) })
    expect((await runSource(SRC, d)).status).toBe('disabled')
    expect(d.fetchText).not.toHaveBeenCalled()
    expect(d.upsertRows).not.toHaveBeenCalled()
  })
  it('does nothing if the row is missing', async () => {
    const d = deps({ getStatus: vi.fn(async () => null) })
    expect((await runSource(SRC, d)).status).toBe('disabled')
    expect(d.fetchText).not.toHaveBeenCalled()
  })
  it('will not ask the site again within 20 hours', async () => {
    const d = deps({ getStatus: vi.fn(async () => ({ enabled: true, last_run_at: new Date(NOW.getTime() - 3 * 3_600_000).toISOString() })) })
    expect((await runSource(SRC, d)).status).toBe('skipped')
    expect(d.fetchText).not.toHaveBeenCalled()
  })
  it('runs again after 20 hours', async () => {
    const d = deps({ getStatus: vi.fn(async () => ({ enabled: true, last_run_at: new Date(NOW.getTime() - 21 * 3_600_000).toISOString() })) })
    expect((await runSource(SRC, d)).status).toBe('ok')
  })
  it('reads robots.txt first, then fetches exactly one page', async () => {
    const d = deps()
    await runSource(SRC, d)
    expect(d.fetchText.mock.calls.map((c) => c[0])).toEqual(['https://nutritioncare.org/robots.txt', ASPEN_PAGE_URL])
  })
  it('stops without fetching the page if robots.txt disallows it', async () => {
    const d = deps({ fetchText: vi.fn(async () => ({ ok: true, status: 200, text: 'User-agent: *\nDisallow: /education/' })) })
    const r = await runSource(SRC, d)
    expect(r.status).toBe('blocked')
    expect(d.fetchText).toHaveBeenCalledTimes(1)
    expect(d.upsertRows).not.toHaveBeenCalled()
  })
  it('stops if robots.txt cannot be read', async () => {
    const d = deps({ fetchText: vi.fn(async () => ({ ok: false, status: 503, text: '' })) })
    expect((await runSource(SRC, d)).status).toBe('blocked')
    expect(d.fetchText).toHaveBeenCalledTimes(1)
  })
  it('saves only the valid upcoming events, then clears old ones', async () => {
    const d = deps()
    const r = await runSource(SRC, d)
    expect(r).toMatchObject({ status: 'ok', count: 3 })
    const rows = d.upsertRows.mock.calls[0]![0]
    expect(rows).toHaveLength(3)
    expect(rows.every((x) => x.source === 'aspen' && x.url.startsWith('https://nutritioncare.org/'))).toBe(true)
    expect(d.deleteOld).toHaveBeenCalledWith('aspen', '2026-11-10')
  })
  it('changes nothing and says so if the page yields no events', async () => {
    const d = deps({ fetchText: vi.fn(async (url: string) => (url.endsWith('/robots.txt') ? { ok: true, status: 404, text: '' } : { ok: true, status: 200, text: '<html>redesigned</html>' })) })
    const r = await runSource(SRC, d)
    expect(r.status).toBe('no_items')
    expect(d.upsertRows).not.toHaveBeenCalled()
    expect(d.deleteOld).not.toHaveBeenCalled()
  })
  it('reports an error if the page cannot be fetched or saved', async () => {
    const d1 = deps({ fetchText: vi.fn(async (url: string) => (url.endsWith('/robots.txt') ? { ok: true, status: 404, text: '' } : { ok: false, status: 500, text: '' })) })
    expect((await runSource(SRC, d1)).status).toBe('error')
    const d2 = deps({ upsertRows: vi.fn(async () => false) })
    expect((await runSource(SRC, d2)).status).toBe('error')
    expect(d2.deleteOld).not.toHaveBeenCalled()
  })
  it('records each real run in the status row, but not a skip or an off switch', async () => {
    const d = deps()
    await runSource(SRC, d)
    expect(d.saveStatus).toHaveBeenCalledWith('aspen', 'ok', 3, expect.any(String))
    const off = deps({ getStatus: vi.fn(async () => ({ enabled: false, last_run_at: null })) })
    await runSource(SRC, off)
    expect(off.saveStatus).not.toHaveBeenCalled()
  })
})
