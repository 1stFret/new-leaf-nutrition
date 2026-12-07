import { isValidEmail, normalizeEmail } from './auth'

export const REQUESTER_TYPES = [
  { value: 'rd', label: 'RD / RDN' },
  { value: 'student', label: 'Dietetic student or intern' },
  { value: 'other', label: 'Other healthcare professional' },
] as const

export type RequesterType = (typeof REQUESTER_TYPES)[number]['value']
export type RequestStatus = 'pending' | 'approved' | 'declined'

export function requesterLabel(value: string): string {
  return REQUESTER_TYPES.find((t) => t.value === value)?.label ?? value
}

export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

export interface RequestInput {
  name: string
  email: string
  type: string
}

export type RequestCheck =
  | { ok: true; value: { name: string; email: string; role_type: RequesterType } }
  | { ok: false; errors: string[] }

/** Same limits as the database, so people get a clear message before anything is sent. */
export function validateRequest(input: RequestInput): RequestCheck {
  const errors: string[] = []
  const name = cleanName(input.name)
  const email = normalizeEmail(input.email)
  const type = REQUESTER_TYPES.find((t) => t.value === input.type)?.value

  if (name.length < 1) errors.push('Please enter your name.')
  else if (name.length > 100) errors.push('Please shorten your name to 100 characters or fewer.')
  if (!isValidEmail(email) || email.length > 254) errors.push('Please enter a valid email address.')
  if (!type) errors.push('Please choose which describes you best.')

  if (errors.length > 0 || !type) return { ok: false, errors }
  return { ok: true, value: { name, email, role_type: type } }
}

/** Postgres code for "that email already has a request". Shown to the person as success so nothing is revealed. */
export function isDuplicateRequestError(code: string | undefined): boolean {
  return code === '23505'
}

export function nextStatusLabel(status: RequestStatus): string {
  return status === 'pending' ? 'Pending' : status === 'approved' ? 'Approved' : 'Declined'
}
