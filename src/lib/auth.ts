// Pure helpers for sign-in. No network calls and no storage here, so they are easy to test.

export type Role = 'admin' | 'dietitian'

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(raw))
}

/** Keep digits only, so "123 456" or "123-456" pasted from an email still works. */
export function normalizeCode(raw: string): string {
  return raw.replace(/\D/g, '')
}

/** Supabase email codes are 6 digits by default and can be set up to 8. */
export function isCompleteCode(raw: string): boolean {
  const n = normalizeCode(raw).length
  return n >= 6 && n <= 8
}

export function parseRole(value: unknown): Role | null {
  return value === 'admin' || value === 'dietitian' ? value : null
}

/**
 * The app wants the project's base address. Accept the REST address by mistake
 * (".../rest/v1/") and trim it back.
 */
export function normalizeSupabaseUrl(raw: string | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '')
  return /^https:\/\/[^\s/]+$/i.test(trimmed) ? trimmed : null
}

/**
 * With sign-up switched off, Supabase answers an unknown email with an error. We treat that
 * exactly like success so the screen never reveals who is or isn't a member.
 */
export function isUnknownUserError(message: string | undefined): boolean {
  return !!message && /signups? not allowed|user not found|not allowed for otp/i.test(message)
}

export function friendlySendError(message: string | undefined): string {
  if (message && /rate limit|too many|seconds/i.test(message)) {
    return 'Too many requests. Please wait a minute, then try again.'
  }
  return 'We couldn’t send a code right now. Check your connection and try again.'
}

export function friendlyVerifyError(message: string | undefined): string {
  if (message && /expired|invalid/i.test(message)) {
    return 'That code didn’t work. It may have expired. Go back and request a new one.'
  }
  return 'We couldn’t check that code right now. Check your connection and try again.'
}
