import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react'
import { LeafMark } from '../components/LeafMark'
import { useAuth } from '../state/auth'
import { supabase } from '../lib/supabase'
import { REQUESTER_TYPES, isDuplicateRequestError, validateRequest } from '../lib/requests'

const INPUT =
  'h-12 w-full rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none'
const PRIMARY =
  'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 text-lg font-bold text-white hover:bg-sage-700 active:bg-sage-800 disabled:cursor-not-allowed disabled:opacity-50'

export default function RequestAccessPage() {
  const { status, configured } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [type, setType] = useState('')
  const [trap, setTrap] = useState('') // hidden field: people leave it empty, bots fill it in
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [done, setDone] = useState(false)

  if (status === 'signedIn') return <Navigate to="/" replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const check = validateRequest({ name, email, type })
    if (!check.ok) {
      setErrors(check.errors)
      return
    }
    setErrors([])
    // A bot that filled the hidden field gets the same "thanks" but nothing is sent.
    if (trap.trim() !== '') {
      setDone(true)
      return
    }
    if (!supabase) {
      setErrors(['Requests aren’t set up on this site yet.'])
      return
    }
    setBusy(true)
    const { error } = await supabase.from('access_requests').insert(check.value)
    setBusy(false)
    // A repeat request for the same email looks like success, so nobody can tell who has asked or who is a member.
    if (error && !isDuplicateRequestError(error.code)) {
      setErrors(['We couldn’t send your request right now. Check your connection and try again.'])
      return
    }
    setDone(true)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <LeafMark className="h-16 w-16" />
        <h1 className="mt-4 font-display text-[32px] font-semibold text-wood-700">Request access</h1>
        <p className="mt-1 text-ink-soft">New Leaf is for registered dietitians. Requests are reviewed by hand.</p>
      </div>

      <div className="rounded-2xl border border-wood-100 bg-paper p-5 shadow-[0_1px_2px_rgba(92,67,47,0.06)] sm:p-6">
        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 size={40} className="mx-auto text-sage-600" aria-hidden="true" />
            <p className="text-lg font-bold text-ink">Thanks, your request was sent.</p>
            <p className="text-ink-soft">If you’re approved, you’ll be added and can sign in with a code sent to that email address.</p>
            <Link to="/signin" className="inline-flex items-center gap-1.5 text-[15px] font-bold text-sage-700 hover:underline">
              <ArrowLeft size={18} aria-hidden="true" /> Back to sign in
            </Link>
          </div>
        ) : !configured ? (
          <p className="rounded-xl bg-amber-soft p-4 text-amber-ink">Requests aren’t set up on this site yet.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="req-name" className="mb-1.5 block text-[15px] font-bold text-ink">
                Your name
              </label>
              <input id="req-name" type="text" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
            </div>
            <div>
              <label htmlFor="req-email" className="mb-1.5 block text-[15px] font-bold text-ink">
                Email address
              </label>
              <input
                id="req-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="req-type" className="mb-1.5 block text-[15px] font-bold text-ink">
                Which describes you best?
              </label>
              <select id="req-type" value={type} onChange={(e) => setType(e.target.value)} className={INPUT}>
                <option value="">Choose one…</option>
                {REQUESTER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Hidden from people and screen readers; bots tend to fill every field. */}
            <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <label htmlFor="req-website">Website</label>
              <input id="req-website" type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
            </div>

            {errors.length > 0 && (
              <ul role="alert" className="list-disc space-y-1 rounded-xl bg-rose-soft p-3 pl-7 text-rose-ink">
                {errors.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
              Send request
            </button>
            <p className="text-center text-sm text-ink-soft">We’ll only use your name and email to review your request. Please don’t include any patient information.</p>
            <p className="text-center">
              <Link to="/signin" className="text-[15px] font-bold text-sage-700 hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
