import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { LeafMark } from '../components/LeafMark'
import { useAuth } from '../state/auth'
import { validateFirstName } from '../lib/names'

/** Shown once, right after a member's first sign-in, until they give a first name. */
export default function NamePromptPage() {
  const { saveDisplayName } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const check = validateFirstName(name)
    if (!check.ok) {
      setError(check.message)
      return
    }
    setBusy(true)
    setError(null)
    const res = await saveDisplayName(check.value)
    setBusy(false)
    if (!res.ok) setError(res.message)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <LeafMark className="h-16 w-16" />
        <h1 className="mt-4 font-display text-[32px] font-semibold text-wood-700">Welcome to New Leaf</h1>
        <p className="mt-1 text-ink-soft">One quick thing so we can greet you properly.</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border border-wood-100 bg-paper p-5 shadow-[0_1px_2px_rgba(92,67,47,0.06)] sm:p-6">
        <div>
          <label htmlFor="first-name" className="mb-1.5 block text-[15px] font-bold text-ink">
            What should we call you?
          </label>
          <input
            id="first-name"
            type="text"
            autoComplete="given-name"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-12 w-full rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none"
            placeholder="First name"
          />
          <p className="mt-1.5 text-sm text-ink-soft">Shown in your greeting. You can change it later in Settings. Please don’t enter patient information anywhere in this app.</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-rose-soft p-3 text-rose-ink">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-5 text-lg font-bold text-white hover:bg-sage-700 active:bg-sage-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
          Continue
        </button>
      </form>
    </div>
  )
}
