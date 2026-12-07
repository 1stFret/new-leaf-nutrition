import { describe, expect, it } from 'vitest'
import {
  friendlySendError,
  friendlyVerifyError,
  isCompleteCode,
  isUnknownUserError,
  isValidEmail,
  normalizeCode,
  normalizeEmail,
  normalizeSupabaseUrl,
  parseRole,
} from './auth'

describe('email', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Jane.Doe@Example.COM ')).toBe('jane.doe@example.com')
  })
  it('validates basic shapes', () => {
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail(' a@b.co ')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('a b@c.com')).toBe(false)
    expect(isValidEmail('')).toBe(false)
  })
})

describe('code', () => {
  it('keeps digits only', () => {
    expect(normalizeCode('123 456')).toBe('123456')
    expect(normalizeCode('123-456')).toBe('123456')
    expect(normalizeCode(' 12a3456 ')).toBe('123456')
  })
  it('accepts 6 to 8 digits', () => {
    expect(isCompleteCode('12345')).toBe(false)
    expect(isCompleteCode('123456')).toBe(true)
    expect(isCompleteCode('123 456 78')).toBe(true)
    expect(isCompleteCode('123456789')).toBe(false)
  })
})

describe('role', () => {
  it('accepts only the two known roles', () => {
    expect(parseRole('admin')).toBe('admin')
    expect(parseRole('dietitian')).toBe('dietitian')
    expect(parseRole('owner')).toBeNull()
    expect(parseRole(undefined)).toBeNull()
  })
})

describe('supabase url', () => {
  it('trims a pasted REST address back to the base', () => {
    expect(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/')).toBe('https://abc.supabase.co')
    expect(normalizeSupabaseUrl('https://abc.supabase.co/')).toBe('https://abc.supabase.co')
    expect(normalizeSupabaseUrl('https://abc.supabase.co')).toBe('https://abc.supabase.co')
  })
  it('rejects blanks and non-https', () => {
    expect(normalizeSupabaseUrl(undefined)).toBeNull()
    expect(normalizeSupabaseUrl('')).toBeNull()
    expect(normalizeSupabaseUrl('http://abc.supabase.co')).toBeNull()
    expect(normalizeSupabaseUrl('not a url')).toBeNull()
  })
})

describe('error wording', () => {
  it('treats sign-up-disabled errors as unknown user', () => {
    expect(isUnknownUserError('Signups not allowed for otp')).toBe(true)
    expect(isUnknownUserError('User not found')).toBe(true)
    expect(isUnknownUserError('email rate limit exceeded')).toBe(false)
    expect(isUnknownUserError(undefined)).toBe(false)
  })
  it('gives plain messages', () => {
    expect(friendlySendError('email rate limit exceeded')).toMatch(/wait a minute/)
    expect(friendlySendError('boom')).toMatch(/couldn’t send/)
    expect(friendlyVerifyError('Token has expired or is invalid')).toMatch(/new one/)
    expect(friendlyVerifyError('network')).toMatch(/couldn’t check/)
  })
})
