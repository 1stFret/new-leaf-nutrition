import { describe, expect, it } from 'vitest'
import { cleanName, isDuplicateRequestError, nextStatusLabel, requesterLabel, validateRequest } from './requests'

describe('access request validation', () => {
  it('accepts a good request and tidies it', () => {
    const r = validateRequest({ name: '  Jane   Q  Doe ', email: ' Jane@Example.COM ', type: 'rd' })
    expect(r).toEqual({ ok: true, value: { name: 'Jane Q Doe', email: 'jane@example.com', role_type: 'rd' } })
  })
  it('reports every problem at once', () => {
    const r = validateRequest({ name: ' ', email: 'nope', type: '' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toHaveLength(3)
  })
  it('rejects unknown types and over-long names', () => {
    expect(validateRequest({ name: 'A', email: 'a@b.co', type: 'admin' }).ok).toBe(false)
    expect(validateRequest({ name: 'x'.repeat(101), email: 'a@b.co', type: 'other' }).ok).toBe(false)
    expect(validateRequest({ name: 'x'.repeat(100), email: 'a@b.co', type: 'other' }).ok).toBe(true)
  })
  it('collapses whitespace in names', () => {
    expect(cleanName('  a \n b  ')).toBe('a b')
  })
  it('recognises the duplicate-email database error', () => {
    expect(isDuplicateRequestError('23505')).toBe(true)
    expect(isDuplicateRequestError('42501')).toBe(false)
    expect(isDuplicateRequestError(undefined)).toBe(false)
  })
  it('has plain labels', () => {
    expect(requesterLabel('student')).toBe('Dietetic student or intern')
    expect(nextStatusLabel('pending')).toBe('Pending')
    expect(nextStatusLabel('declined')).toBe('Declined')
  })
})
