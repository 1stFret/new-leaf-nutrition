import { describe, expect, it, vi } from 'vitest'
import { approveRequest, firstNameFrom, type Deps, type RequestRow } from '../../supabase/functions/approve-request/logic'
import { firstNameFromFull, welcomeMessage } from './welcome'

const ID = '123e4567-e89b-12d3-a456-426614174000'
const row = (over: Partial<RequestRow> = {}): RequestRow => ({ id: ID, name: 'Jane Q Doe', email: '  Jane@Example.COM ', status: 'pending', ...over })

function deps(over: Partial<Deps> = {}) {
  const d = {
    callerId: 'admin-1' as string | null,
    isAdmin: vi.fn(async () => true),
    loadRequest: vi.fn(async () => row()),
    createAccount: vi.fn(async () => ({ kind: 'created' as const })),
    markApproved: vi.fn(async () => true),
    ...over,
  }
  return d
}

describe('approveRequest: who may call it', () => {
  it('rejects a signed-out caller and does nothing else', async () => {
    const d = deps({ callerId: null })
    const out = await approveRequest(ID, d)
    expect(out.status).toBe(401)
    expect(d.isAdmin).not.toHaveBeenCalled()
    expect(d.createAccount).not.toHaveBeenCalled()
  })
  it('rejects a signed-in non-admin before loading anything', async () => {
    const d = deps({ isAdmin: vi.fn(async () => false) })
    const out = await approveRequest(ID, d)
    expect(out.status).toBe(403)
    expect(d.loadRequest).not.toHaveBeenCalled()
    expect(d.createAccount).not.toHaveBeenCalled()
    expect(d.markApproved).not.toHaveBeenCalled()
  })
  it('does not reveal whether a request exists to a non-admin (bad id and good id look the same)', async () => {
    const d = deps({ isAdmin: vi.fn(async () => false) })
    expect((await approveRequest('garbage', d)).status).toBe(403)
    expect((await approveRequest(ID, d)).status).toBe(403)
  })
})

describe('approveRequest: the request', () => {
  it('rejects ids that are not uuids', async () => {
    for (const bad of [undefined, null, 42, '', 'abc', `${ID}; drop table`, { id: ID }]) {
      const d = deps()
      expect((await approveRequest(bad, d)).status).toBe(400)
      expect(d.createAccount).not.toHaveBeenCalled()
    }
  })
  it('404 when the request is missing', async () => {
    const d = deps({ loadRequest: vi.fn(async () => null) })
    expect((await approveRequest(ID, d)).status).toBe(404)
    expect(d.createAccount).not.toHaveBeenCalled()
  })
  it('409 when the request is not pending (already approved or declined)', async () => {
    for (const status of ['approved', 'declined']) {
      const d = deps({ loadRequest: vi.fn(async () => row({ status })) })
      expect((await approveRequest(ID, d)).status).toBe(409)
      expect(d.createAccount).not.toHaveBeenCalled()
      expect(d.markApproved).not.toHaveBeenCalled()
    }
  })
})

describe('approveRequest: creating the account', () => {
  it('creates the account from the SAVED email (tidied) and the first name, then marks approved', async () => {
    const d = deps()
    const out = await approveRequest(ID, d)
    expect(d.createAccount).toHaveBeenCalledWith('jane@example.com', 'Jane')
    expect(d.markApproved).toHaveBeenCalledWith(ID)
    expect(out).toEqual({
      status: 200,
      body: { ok: true, message: 'Approved. The account was created.', firstName: 'Jane', email: 'jane@example.com', alreadyHadAccount: false },
    })
  })
  it('creates the account BEFORE marking the request approved', async () => {
    const order: string[] = []
    const d = deps({
      createAccount: vi.fn(async () => (order.push('create'), { kind: 'created' as const })),
      markApproved: vi.fn(async () => (order.push('mark'), true)),
    })
    await approveRequest(ID, d)
    expect(order).toEqual(['create', 'mark'])
  })
  it('an email that already has an account still gets marked approved, and says so', async () => {
    const d = deps({ createAccount: vi.fn(async () => ({ kind: 'exists' as const })) })
    const out = await approveRequest(ID, d)
    expect(out.status).toBe(200)
    expect(out.body.alreadyHadAccount).toBe(true)
    expect(d.markApproved).toHaveBeenCalled()
  })
  it('if the account fails, nothing is marked approved', async () => {
    const d = deps({ createAccount: vi.fn(async () => ({ kind: 'error' as const })) })
    const out = await approveRequest(ID, d)
    expect(out.status).toBe(500)
    expect(d.markApproved).not.toHaveBeenCalled()
  })
  it('if marking fails after creating, it says the account exists', async () => {
    const d = deps({ markApproved: vi.fn(async () => false) })
    const out = await approveRequest(ID, d)
    expect(out.status).toBe(500)
    expect(out.body.message).toMatch(/account was created/)
  })
  it('a name that does not look like a name leaves the first name blank', async () => {
    const d = deps({ loadRequest: vi.fn(async () => row({ name: '12345 x@y.com' })) })
    await approveRequest(ID, d)
    expect(d.createAccount).toHaveBeenCalledWith('jane@example.com', '')
  })
})

describe('first names and the welcome message', () => {
  it('takes the first word, with accents and hyphens', () => {
    expect(firstNameFrom('  Mary-Jo  Smith')).toBe('Mary-Jo')
    expect(firstNameFrom('José García')).toBe('José')
    expect(firstNameFrom("D'Arcy")).toBe("D'Arcy")
    expect(firstNameFrom('')).toBe('')
    expect(firstNameFrom('x'.repeat(41))).toBe('')
    expect(firstNameFromFull('Jane Q Doe')).toBe('Jane')
    expect(firstNameFromFull('me@example.com')).toBe('')
  })
  it('writes a ready-to-send message', () => {
    const m = welcomeMessage('Jane Doe', 'https://example.workers.dev')
    expect(m).toMatch(/^Hi Jane, you’re approved/)
    expect(m).toContain('https://example.workers.dev')
    expect(m).toMatch(/6-digit code/)
    expect(welcomeMessage('', 'https://x.dev')).toMatch(/^Hi, you’re approved/)
  })
})
