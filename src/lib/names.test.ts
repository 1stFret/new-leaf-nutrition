import { describe, expect, it } from 'vitest'
import { cleanFirstName, greetingLine, timeOfDayGreeting, validateFirstName } from './names'

const at = (h: number) => new Date(2026, 11, 7, h, 30)

describe('first name', () => {
  it('tidies spacing', () => {
    expect(cleanFirstName('  Mary   Ann ')).toBe('Mary Ann')
  })
  it('accepts ordinary names, including accents, hyphens and apostrophes', () => {
    for (const n of ['Taylor', 'Mary-Jo', "D'Arcy", 'José', 'Zoë', 'Ann Marie']) {
      expect(validateFirstName(n)).toEqual({ ok: true, value: n })
    }
  })
  it('rejects blanks, emails, digits and very long input', () => {
    expect(validateFirstName('   ').ok).toBe(false)
    expect(validateFirstName('me@example.com').ok).toBe(false)
    expect(validateFirstName('Taylor2').ok).toBe(false)
    expect(validateFirstName('x'.repeat(41)).ok).toBe(false)
    expect(validateFirstName('x'.repeat(40)).ok).toBe(true)
  })
})

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(timeOfDayGreeting(at(0))).toBe('Good morning')
    expect(timeOfDayGreeting(at(11))).toBe('Good morning')
    expect(timeOfDayGreeting(at(12))).toBe('Good afternoon')
    expect(timeOfDayGreeting(at(16))).toBe('Good afternoon')
    expect(timeOfDayGreeting(at(17))).toBe('Good evening')
    expect(timeOfDayGreeting(at(23))).toBe('Good evening')
  })
  it('adds the name when there is one', () => {
    expect(greetingLine('Taylor', at(9))).toBe('Good morning, Taylor.')
    expect(greetingLine('  Taylor ', at(14))).toBe('Good afternoon, Taylor.')
    expect(greetingLine(null, at(20))).toBe('Good evening.')
    expect(greetingLine('', at(20))).toBe('Good evening.')
  })
})
