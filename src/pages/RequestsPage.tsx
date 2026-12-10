import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Check, Copy, Loader2, RotateCcw, Trash2, X } from 'lucide-react'
import { Card } from '../components/ui'
import { useAuth } from '../state/auth'
import { supabase } from '../lib/supabase'
import { nextStatusLabel, requesterLabel, type RequestStatus } from '../lib/requests'
import { welcomeMessage } from '../lib/welcome'

interface AccessRequest {
  id: string
  name: string
  email: string
  role_type: string
  status: RequestStatus
  created_at: string
}

const BADGE: Record<RequestStatus, string> = {
  pending: 'bg-amber-soft text-amber-ink',
  approved: 'bg-sage-100 text-sage-800',
  declined: 'bg-rose-soft text-rose-ink',
}

const BTN =
  'inline-flex h-11 items-center gap-1.5 rounded-xl border px-3.5 text-[15px] font-bold disabled:cursor-not-allowed disabled:opacity-50'

/** Admin-only list of people who asked to join. Approving creates their account. */
export default function RequestsPage() {
  const { status, role } = useAuth()
  const [rows, setRows] = useState<AccessRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [welcome, setWelcome] = useState<{ email: string; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error: err } = await supabase
      .from('access_requests')
      .select('id, name, email, role_type, status, created_at')
      .order('created_at', { ascending: false })
    if (err) {
      setError('We couldn’t load requests. Have you run request-access.sql in Supabase?')
      return
    }
    setError(null)
    setRows((data ?? []) as AccessRequest[])
  }, [])

  useEffect(() => {
    if (role === 'admin') void load()
  }, [role, load])

  // Wait for the profile to load before deciding who may see this page.
  if (status === 'signedIn' && role === null) return <p className="text-ink-soft">Loading…</p>
  if (role !== 'admin') return <Navigate to="/" replace />

  const showWelcome = (r: Pick<AccessRequest, 'name' | 'email'>) => {
    setCopied(false)
    setWelcome({ email: r.email, text: welcomeMessage(r.name, window.location.origin) })
  }

  /** Approving runs the server function, which checks you're an admin and creates the account. */
  const approve = async (r: AccessRequest) => {
    if (!supabase) return
    setBusyId(r.id)
    setError(null)
    const { data, error: err } = await supabase.functions.invoke('approve-request', { body: { requestId: r.id } })
    setBusyId(null)
    if (err) {
      let message = 'We couldn’t approve that right now. Is the approve-request function deployed in Supabase?'
      const ctx = (err as { context?: unknown }).context
      if (ctx instanceof Response) {
        try {
          const j = (await ctx.json()) as { message?: string }
          if (j?.message) message = j.message
        } catch {
          /* keep the generic message */
        }
      }
      await load() // refresh first, because loading clears any old message
      setError(message)
      return
    }
    if (data?.ok) showWelcome(r)
    await load()
  }

  const setStatus = async (id: string, next: RequestStatus) => {
    if (!supabase) return
    setBusyId(id)
    const { error: err } = await supabase.from('access_requests').update({ status: next }).eq('id', id)
    setBusyId(null)
    if (err) setError('That change didn’t save. Try again.')
    else await load()
  }

  const remove = async (id: string) => {
    if (!supabase) return
    setBusyId(id)
    const { error: err } = await supabase.from('access_requests').delete().eq('id', id)
    setBusyId(null)
    if (err) setError('That request couldn’t be deleted. Try again.')
    else await load()
  }

  const copy = async () => {
    if (!welcome) return
    try {
      await navigator.clipboard.writeText(welcome.text)
      setCopied(true)
    } catch {
      setCopied(false) // the text stays selectable below
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold">Access requests</h1>
        <p className="mt-1 text-ink-soft">
          People who asked to join. <strong className="text-ink">Approve</strong> creates their account right away, so vet each person first. Then send them the
          welcome message below. Delete requests once you’re done with them.
        </p>
        <Link to="/settings" className="mt-2 inline-block text-[15px] font-bold text-sage-700 hover:underline">
          Back to Settings
        </Link>
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-soft p-3 text-rose-ink">{error}</p>}

      {welcome && (
        <Card title="Send this to the new member">
          <p className="text-sm text-ink-soft">
            Account created for <strong className="text-ink">{welcome.email}</strong>. Paste this into a text or email.
          </p>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-wood-100 bg-cream p-3 font-sans text-[15px] text-ink">{welcome.text}</pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy()} className={`${BTN} border-sage-200 bg-sage-50 text-sage-800 hover:bg-sage-100`}>
              <Copy size={18} aria-hidden="true" /> {copied ? 'Copied' : 'Copy message'}
            </button>
            <button type="button" onClick={() => setWelcome(null)} className={`${BTN} border-wood-200 bg-white text-wood-700 hover:bg-wood-100`}>
              Done
            </button>
          </div>
        </Card>
      )}

      {rows === null && !error ? (
        <p className="flex items-center gap-2 text-ink-soft">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : rows && rows.length === 0 ? (
        <Card>
          <p className="text-ink-soft">No requests right now.</p>
        </Card>
      ) : (
        rows?.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-lg font-bold text-ink">{r.name}</p>
                <p className="break-all text-ink-soft">{r.email}</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {requesterLabel(r.role_type)} · {new Date(r.created_at).toLocaleDateString()}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-bold ${BADGE[r.status]}`}>{nextStatusLabel(r.status)}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {r.status === 'pending' && (
                <>
                  <button type="button" disabled={busyId === r.id} onClick={() => void approve(r)} className={`${BTN} border-sage-200 bg-sage-50 text-sage-800 hover:bg-sage-100`}>
                    {busyId === r.id ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />} Approve and create account
                  </button>
                  <button type="button" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'declined')} className={`${BTN} border-wood-200 bg-white text-wood-700 hover:bg-wood-100`}>
                    <X size={18} aria-hidden="true" /> Decline
                  </button>
                </>
              )}
              {r.status === 'approved' && (
                <button type="button" onClick={() => showWelcome(r)} className={`${BTN} border-sage-200 bg-sage-50 text-sage-800 hover:bg-sage-100`}>
                  <Copy size={18} aria-hidden="true" /> Show welcome message
                </button>
              )}
              {r.status === 'declined' && (
                <button type="button" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'pending')} className={`${BTN} border-wood-200 bg-white text-wood-700 hover:bg-wood-100`}>
                  <RotateCcw size={18} aria-hidden="true" /> Move back to pending
                </button>
              )}
              <button type="button" disabled={busyId === r.id} onClick={() => void remove(r.id)} className={`${BTN} border-rose-soft bg-white text-rose-ink hover:bg-rose-soft`}>
                <Trash2 size={18} aria-hidden="true" /> Delete
              </button>
            </div>
          </Card>
        ))
      )}
    </div>
  )
}
