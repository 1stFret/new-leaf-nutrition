import { describe, expect, it } from 'vitest'
import { applyFilter, hoursText, isSafeHttpsUrl, prefillFrom, upcoming, validateManual, whenLabel, type ManualInput, type Opportunity } from './opportunities'

const opp = (over: Partial<Opportunity> = {}): Opportunity => ({
  id: 'x', source: 'manual', title: 'T', provider: 'P', url: 'https://example.org/a', starts_on: '2027-01-10', ends_on: null,
  hours: 1, format: 'live', is_free: null, is_ethics: false, hidden: false, ...over,
})

describe('isSafeHttpsUrl', () => {
  it('accepts plain https links only', () => {
    expect(isSafeHttpsUrl('https://nutritioncare.org/webinar/x/')).toBe(true)
    expect(isSafeHttpsUrl('http://example.org')).toBe(false)
    expect(isSafeHttpsUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeHttpsUrl('https://user:pw@example.org')).toBe(false)
    expect(isSafeHttpsUrl('https://example.org/a b')).toBe(false)
    expect(isSafeHttpsUrl('not a url')).toBe(false)
  })
})

describe('upcoming', () => {
  const today = '2027-01-01'
  it('drops hidden and finished items, keeps undated ones, sorts soonest first with undated last', () => {
    const list = [
      opp({ id: 'late', starts_on: '2027-03-01' }),
      opp({ id: 'over', starts_on: '2026-12-01' }),
      opp({ id: 'hid', hidden: true }),
      opp({ id: 'anytime', starts_on: null, title: 'Z' }),
      opp({ id: 'soon', starts_on: '2027-01-05' }),
      opp({ id: 'running', starts_on: '2026-12-20', ends_on: '2027-02-01' }),
    ]
    expect(upcoming(list, today).map((o) => o.id)).toEqual(['running', 'soon', 'late', 'anytime'])
  })
  it('never lists an item whose link is not a plain https link', () => {
    expect(upcoming([opp({ url: 'javascript:alert(1)' }), opp({ id: 'ok' })], today).map((o) => o.id)).toEqual(['ok'])
  })
  it('an event today is still upcoming', () => {
    expect(upcoming([opp({ starts_on: today })], today)).toHaveLength(1)
  })
})

describe('applyFilter', () => {
  const list = [opp({ id: 'a', is_free: true }), opp({ id: 'b', is_ethics: true, format: 'on-demand' }), opp({ id: 'c', format: 'course' })]
  it('filters by tag', () => {
    expect(applyFilter(list, 'all')).toHaveLength(3)
    expect(applyFilter(list, 'free').map((o) => o.id)).toEqual(['a'])
    expect(applyFilter(list, 'ethics').map((o) => o.id)).toEqual(['b'])
    expect(applyFilter(list, 'live').map((o) => o.id)).toEqual(['a'])
    expect(applyFilter(list, 'on-demand').map((o) => o.id)).toEqual(['b'])
  })
  it('does not treat "unknown free" as free', () => {
    expect(applyFilter([opp({ is_free: null })], 'free')).toHaveLength(0)
  })
})

describe('labels', () => {
  it('whenLabel', () => {
    expect(whenLabel({ starts_on: null, ends_on: null })).toBe('Anytime')
    expect(whenLabel({ starts_on: '2026-12-16', ends_on: null })).toBe('Dec 16, 2026')
    expect(whenLabel({ starts_on: '2027-01-20', ends_on: '2027-03-12' })).toBe('Jan 20, 2027 to Mar 12, 2027')
  })
  it('hoursText says the hours are as listed, not promised', () => {
    expect(hoursText(null)).toBeNull()
    expect(hoursText(1)).toBe('1.0 hr listed')
    expect(hoursText(15.5)).toBe('15.5 hr listed')
  })
})

describe('validateManual', () => {
  const good: ManualInput = { title: ' Tube feeding update ', provider: 'TAND', url: 'https://example.org/e', startsOn: '2027-04-24', endsOn: '', hours: '1.5', format: 'live', isFree: false, isEthics: false }
  it('cleans and accepts a good entry', () => {
    const r = validateManual(good)
    expect(r.ok && r.value).toMatchObject({ title: 'Tube feeding update', provider: 'TAND', starts_on: '2027-04-24', ends_on: null, hours: 1.5, is_free: false })
  })
  it('collects every problem', () => {
    const r = validateManual({ ...good, title: '', provider: '', url: 'http://x.org', startsOn: '2027-02-30', endsOn: '2027-01-01', hours: '-1' })
    expect(!r.ok && r.errors.length).toBe(5)
  })
  it('rejects an end date with no start date and an end before the start', () => {
    expect(validateManual({ ...good, startsOn: '', endsOn: '2027-05-01' }).ok).toBe(false)
    expect(validateManual({ ...good, endsOn: '2027-04-01' }).ok).toBe(false)
  })
  it('allows no date and no hours', () => {
    const r = validateManual({ ...good, startsOn: '', hours: '' })
    expect(r.ok && r.value.starts_on).toBeNull()
    expect(r.ok && r.value.hours).toBeNull()
  })
})

describe('prefillFrom', () => {
  it('carries only title, provider, hours and ethics, within the CEU form limits', () => {
    const p = prefillFrom(opp({ title: 'x'.repeat(190), provider: 'y'.repeat(120), hours: 1.5, is_ethics: true }))
    expect(p.title).toHaveLength(150)
    expect(p.provider).toHaveLength(100)
    expect(p).toMatchObject({ hours: '1.5', isEthics: true })
    expect(Object.keys(p).sort()).toEqual(['hours', 'isEthics', 'provider', 'title'])
  })
  it('leaves hours blank when the listing has none or an out-of-range value', () => {
    expect(prefillFrom(opp({ hours: null })).hours).toBe('')
    expect(prefillFrom(opp({ hours: 150 })).hours).toBe('')
  })
})
