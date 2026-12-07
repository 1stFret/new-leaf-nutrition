import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { LeafMark } from '../components/LeafMark'
import { TokenNotice } from '../components/TokenNotice'
import { useAuth } from '../state/auth'
import { isCompleteCode, isValidEmail } from '../lib/auth'

const INPUT =
  'h-12 w-full rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none'
const PRIMARY =
  'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 text-lg font-bold text-white hover:bg-sage-700 active:bg-sage-800 disabled:cursor-not-allowed disabled:opacity-50'

export default function SignInPage() {
  const { status, configured, sendCode, verifyCode } = useAuth()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (status === 'signedIn') return <Navigate to="/" replace />

  const onSend = async (e: FormEvent) => {
    e.preventDefault()
    if (!isValidEmail(email) || busy) return
    setBusy(true)
    setError(null)
    const res = await sendCode(email)
    setBusy(false)
    if (res.ok) setStep('code')
    else setError(res.message)
  }

  const onVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (!isCompleteCode(code) || busy) return
    setBusy(true)
    setError(null)
    const res = await verifyCode(email, code)
    setBusy(false)
    if (!res.ok) setError(res.message)
    // On success the session changes and this page redirects to the dashboard.
  }

  const backToEmail = () => {
    setStep('email')
    setCode('')
    setError(null)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <LeafMark className="h-16 w-16" />
        <h1 className="mt-4 font-display text-[32px] font-semibold text-wood-700">New Leaf</h1>
        <p className="mt-1 text-ink-soft">Tools for registered dietitians. Members only.</p>
      </div>

      <div className="rounded-2xl border border-wood-100 bg-paper p-5 shadow-[0_1px_2px_rgba(92,67,47,0.06)] sm:p-6">
        {!configured ? (
          <p className="rounded-xl bg-amber-soft p-4 text-amber-ink">
            Sign-in isn’t set up on this site yet. The site owner needs to add the Supabase settings and rebuild.
          </p>
        ) : step === 'email' ? (
          <form onSubmit={onSend} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signin-email" className="mb-1.5 block text-[15px] font-bold text-ink">
                Email address
              </label>
              <input
                id="signin-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT}
                placeholder="you@example.com"
              />
              <p className="mt-1.5 text-sm text-ink-soft">We’ll email you a 6-digit code. Accounts are by invitation only.</p>
            </div>
            {error && <p role="alert" className="rounded-xl bg-rose-soft p-3 text-rose-ink">{error}</p>}
            <button type="submit" disabled={!isValidEmail(email) || busy} className={PRIMARY}>
              {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
              Send my code
            </button>
          </form>
        ) : (
          <form onSubmit={onVerify} className="space-y-4" noValidate>
            <button type="button" onClick={backToEmail} className="inline-flex items-center gap-1.5 text-[15px] font-bold text-sage-700 hover:underline">
              <ArrowLeft size={18} aria-hidden="true" /> Use a different email
            </button>
            <p className="text-ink-soft">
              If <strong className="text-ink">{email.trim()}</strong> is on the member list, a code is on its way. It can take a minute to arrive.
            </p>
            <div>
              <label htmlFor="signin-code" className="mb-1.5 block text-[15px] font-bold text-ink">
                6-digit code
              </label>
              <input
                id="signin-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                spellCheck={false}
                maxLength={11}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={`${INPUT} num tracking-[0.3em]`}
                placeholder="123456"
              />
            </div>
            {error && <p role="alert" className="rounded-xl bg-rose-soft p-3 text-rose-ink">{error}</p>}
            <button type="submit" disabled={!isCompleteCode(code) || busy} className={PRIMARY}>
              {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
              Sign in
            </button>
          </form>
        )}
      </div>

      <p className="mt-5 text-center text-[15px] text-ink-soft">
        Not a member yet?{' '}
        <Link to="/request-access" className="font-bold text-sage-700 hover:underline">
          Request access
        </Link>
      </p>

      <div className="mt-5">
        <TokenNotice />
      </div>
    </div>
  )
}
