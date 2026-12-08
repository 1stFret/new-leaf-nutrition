import { describe, expect, it } from 'vitest'
import { CDR_REQUIREMENTS } from './clinicalData'
import { daysBetween, defaultsFor, formatYmd, hoursLabel, parseYmd, summarize, todayYmd, validateCycle, validateEntry } from './ceu'

describe('CDR defaults (cdrnet.org, checked 2026-12)', () => {
  it('RD needs 75 hours with 1 in ethics or health equity; DTR needs 50 with 1', () => {
    expect(CDR_REQUIREMENTS.RD).toMatchObject({ totalHours: 75, ethicsHours: 1 })
    expect(CDR_REQUIREMENTS.DTR).toMatchObject({ totalHours: 50, ethicsHours: 1 })
    expect(defaultsFor('RD')).toEqual({ requiredHours: '75', ethicsHours: '1' })
  })
})

describe('dates', () => {
  it('parses real dates only', () => {
    expect(parseYmd('2026-12-31')).not.toBeNull()
    expect(parseYmd('2026-02-30')).toBeNull()
    expect(parseYmd('12/31/2026')).toBeNull()
    expect(parseYmd('')).toBeNull()
  })
  it('counts days, including across a leap day', () => {
    expect(daysBetween('2026-12-07', '2026-12-31')).toBe(24)
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetween('2026-12-31', '2026-12-07')).toBe(-24)
    expect(daysBetween('nope', '2026-12-07')).toBeNull()
  })
  it('formats without time-zone drift and builds today from the local clock', () => {
    expect(formatYmd('2031-06-01')).toBe('Jun 1, 2031')
    expect(todayYmd(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07')
    expect(todayYmd(new Date(2026, 0, 2, 0, 1))).toBe('2026-01-02')
  })
})

describe('cycle validation', () => {
  const good = { credential: 'RD', start: '2026-06-01', end: '2031-05-31', requiredHours: '75', ethicsHours: '1' }
  it('accepts a normal cycle', () => {
    expect(validateCycle(good)).toEqual({
      ok: true,
      value: { credential: 'RD', cycle_start: '2026-06-01', cycle_end: '2031-05-31', required_hours: 75, required_ethics_hours: 1 },
    })
  })
  it('reports each problem', () => {
    const r = validateCycle({ credential: 'x', start: '', end: '2026-01-01', requiredHours: '0', ethicsHours: '' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toHaveLength(4) // credential, start date, hours, ethics hours
  })
  it('requires end after start, sane length, and ethics not above total', () => {
    expect(validateCycle({ ...good, end: '2026-06-01' }).ok).toBe(false)
    expect(validateCycle({ ...good, end: '2060-01-01' }).ok).toBe(false)
    expect(validateCycle({ ...good, ethicsHours: '80' }).ok).toBe(false)
    expect(validateCycle({ ...good, ethicsHours: '0' }).ok).toBe(true)
  })
})

describe('entry validation', () => {
  const good = { title: '  Enteral   Nutrition Update ', provider: 'ASPEN', completedOn: '2026-09-14', hours: '1.5', isEthics: false }
  it('tidies and accepts', () => {
    expect(validateEntry(good)).toEqual({
      ok: true,
      value: { title: 'Enteral Nutrition Update', provider: 'ASPEN', completed_on: '2026-09-14', hours: 1.5, is_ethics: false },
    })
  })
  it('rounds hours to two decimals', () => {
    const r = validateEntry({ ...good, hours: '0.333' })
    expect(r.ok && r.value.hours).toBe(0.33)
  })
  it('rejects blanks, bad dates, zero or huge hours, over-long text', () => {
    expect(validateEntry({ ...good, title: ' ' }).ok).toBe(false)
    expect(validateEntry({ ...good, provider: '' }).ok).toBe(false)
    expect(validateEntry({ ...good, completedOn: '2026-13-01' }).ok).toBe(false)
    expect(validateEntry({ ...good, hours: '0' }).ok).toBe(false)
    expect(validateEntry({ ...good, hours: '-1' }).ok).toBe(false)
    expect(validateEntry({ ...good, hours: '101' }).ok).toBe(false)
    expect(validateEntry({ ...good, title: 'x'.repeat(151) }).ok).toBe(false)
    expect(validateEntry({ ...good, provider: 'x'.repeat(101) }).ok).toBe(false)
  })
})

describe('progress summary', () => {
  // Worked example: RD cycle 2026-06-01 to 2026-12-31, today 2026-12-07.
  //   counted: 1 (ethics) + 24.5 + 0.25 = 25.75 hours earned of 75 -> 49.25 remaining, 34.3%
  //   the 10-hour entry from 2025 falls outside the cycle and is not counted
  //   ethics: 1 of 1 hour -> met; days left: 24
  const cycle = { cycleStart: '2026-06-01', cycleEnd: '2026-12-31', requiredHours: 75, requiredEthicsHours: 1 }
  const entries = [
    { completedOn: '2026-07-01', hours: 1, isEthics: true },
    { completedOn: '2026-08-15', hours: 24.5, isEthics: false },
    { completedOn: '2026-09-01', hours: 0.25, isEthics: false },
    { completedOn: '2025-01-01', hours: 10, isEthics: false },
  ]
  it('matches the worked example', () => {
    expect(summarize(cycle, entries, '2026-12-07')).toEqual({
      earnedHours: 25.75,
      remainingHours: 49.25,
      percent: 34.3,
      ethicsEarnedHours: 1,
      ethicsRemainingHours: 0,
      ethicsMet: true,
      daysLeft: 24,
      cycleOver: false,
      complete: false,
      countedEntries: 3,
      outsideCycleEntries: 1,
    })
  })
  it('counts the first and last day of the cycle', () => {
    const s = summarize(cycle, [{ completedOn: '2026-06-01', hours: 2, isEthics: false }, { completedOn: '2026-12-31', hours: 3, isEthics: false }], '2026-12-07')
    expect(s.earnedHours).toBe(5)
    expect(s.outsideCycleEntries).toBe(0)
  })
  it('adds decimals exactly', () => {
    const s = summarize(cycle, [{ completedOn: '2026-07-01', hours: 0.1, isEthics: false }, { completedOn: '2026-07-02', hours: 0.2, isEthics: false }], '2026-07-03')
    expect(s.earnedHours).toBe(0.3)
  })
  it('is complete only with enough hours AND the ethics hour', () => {
    const big = [{ completedOn: '2026-07-01', hours: 80, isEthics: false }]
    expect(summarize(cycle, big, '2026-12-07')).toMatchObject({ remainingHours: 0, percent: 100, ethicsMet: false, ethicsRemainingHours: 1, complete: false })
    const withEthics = [...big, { completedOn: '2026-07-02', hours: 1, isEthics: true }]
    expect(summarize(cycle, withEthics, '2026-12-07').complete).toBe(true)
  })
  it('flags a finished cycle with negative days left', () => {
    const s = summarize(cycle, [], '2027-01-10')
    expect(s).toMatchObject({ cycleOver: true, daysLeft: -10, earnedHours: 0, remainingHours: 75, percent: 0 })
  })
  it('treats zero required ethics hours as met', () => {
    expect(summarize({ ...cycle, requiredEthicsHours: 0 }, [], '2026-07-01').ethicsMet).toBe(true)
  })
})

describe('labels', () => {
  it('says hour or hours', () => {
    expect(hoursLabel(1)).toBe('1 hour')
    expect(hoursLabel(1.5)).toBe('1.5 hours')
    expect(hoursLabel(0)).toBe('0 hours')
    expect(hoursLabel(75)).toBe('75 hours')
  })
})
