// Decision logic for approving an access request. Pure: every outside action is passed in,
// so it can be tested without Supabase. No Deno or Supabase imports in this file.
//
// Rules, in order:
//   1. The caller must be signed in.
//   2. The caller must be an admin (checked BEFORE anything else is revealed).
//   3. The request id must look like a uuid.
//   4. The request must exist and still be pending.
//   5. The email address comes ONLY from the saved request, never from the caller.
//   6. The request is marked approved only after the account exists.

export interface RequestRow {
  id: string
  name: string
  email: string
  status: string
}

export type CreateResult = { kind: 'created' } | { kind: 'exists' } | { kind: 'error' }

export interface Deps {
  callerId: string | null
  isAdmin: (userId: string) => Promise<boolean>
  loadRequest: (id: string) => Promise<RequestRow | null>
  createAccount: (email: string, firstName: string) => Promise<CreateResult>
  markApproved: (id: string) => Promise<boolean>
}

export interface Outcome {
  status: number
  body: { ok: boolean; message: string; firstName?: string; email?: string; alreadyHadAccount?: boolean }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** First word of the applicant's name if it looks like a real name, otherwise ''. */
export function firstNameFrom(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? ''
  if (first.length < 1 || first.length > 40) return ''
  return /^[\p{L}\p{M}][\p{L}\p{M}'.-]*$/u.test(first) ? first : ''
}

const fail = (status: number, message: string): Outcome => ({ status, body: { ok: false, message } })

export async function approveRequest(requestId: unknown, deps: Deps): Promise<Outcome> {
  if (!deps.callerId) return fail(401, 'Please sign in again.')
  if (!(await deps.isAdmin(deps.callerId))) return fail(403, 'Only admins can approve requests.')

  if (typeof requestId !== 'string' || !UUID.test(requestId)) return fail(400, 'That request id isn’t valid.')

  const row = await deps.loadRequest(requestId)
  if (!row) return fail(404, 'That request wasn’t found. It may have been deleted.')
  if (row.status !== 'pending') return fail(409, 'That request was already handled. Refresh the page.')

  const email = row.email.trim().toLowerCase()
  const firstName = firstNameFrom(row.name)

  const created = await deps.createAccount(email, firstName)
  if (created.kind === 'error') return fail(500, 'We couldn’t create the account. Nothing was changed. Try again, or add them in Supabase by hand.')

  if (!(await deps.markApproved(row.id))) {
    return fail(500, 'The account was created, but the request couldn’t be marked approved. Refresh the page and check.')
  }

  const already = created.kind === 'exists'
  return {
    status: 200,
    body: {
      ok: true,
      message: already ? 'That email already had an account, so the request was marked approved.' : 'Approved. The account was created.',
      firstName,
      email,
      alreadyHadAccount: already,
    },
  }
}
