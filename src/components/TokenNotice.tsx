import { ShieldCheck } from 'lucide-react'

/** Plain-language note on what is saved on the device. Shown on sign-in and in Settings. */
export function TokenNotice() {
  return (
    <div className="flex gap-3 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-[15px] text-ink-soft">
      <ShieldCheck size={22} className="mt-0.5 shrink-0 text-sage-600" aria-hidden="true" />
      <p>
        <strong className="text-ink">What’s saved on this device:</strong> a sign-in token that keeps you logged in. It identifies your account only. This app
        never stores patient information. Calculator entries disappear when you close or reset them.
      </p>
    </div>
  )
}
