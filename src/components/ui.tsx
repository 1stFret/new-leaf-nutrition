import { useId, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronDown, Copy, Minus, Plus, RotateCcw } from 'lucide-react'
import { round } from '../lib/units'

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
export function Card({ title, children, className = '', aside }: { title?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-wood-100 bg-paper p-5 shadow-[0_1px_2px_rgba(92,67,47,0.06)] sm:p-6 ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          {title && <h2 className="text-lg font-semibold text-wood-700">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

// ---------------------------------------------------------------------------
// NumberField — typed input + large +/- steppers + explicit unit label
// ---------------------------------------------------------------------------
export interface NumberFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  unit: string
  step?: number
  min?: number
  max?: number
  decimals?: number
  hint?: ReactNode
  /** Optional unit switcher rendered next to the label. */
  unitToggle?: ReactNode
  optional?: boolean
}

export function NumberField({ label, value, onChange, unit, step = 1, min = 0, max, decimals = 0, hint, unitToggle, optional }: NumberFieldProps) {
  const id = useId()
  const bump = (dir: 1 | -1) => {
    const current = parseFloat(value)
    const base = Number.isFinite(current) ? current : min
    let next = round(base + dir * step, decimals)
    if (next < min) next = min
    if (max != null && next > max) next = max
    onChange(String(next))
  }
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[15px] font-bold text-ink">
          {label}
          {optional && <span className="ml-1.5 font-normal text-ink-faint">(optional)</span>}
        </label>
        {unitToggle}
      </div>
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => bump(-1)}
          aria-label={`Decrease ${label} by ${step} ${unit}`}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-sage-200 bg-sage-50 text-sage-700 active:bg-sage-100 hover:bg-sage-100"
        >
          <Minus size={20} />
        </button>
        <div className="relative flex-1">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            min={min}
            max={max}
            step="any"
            onChange={(e) => onChange(e.target.value)}
            className="num h-12 w-full rounded-xl border border-wood-200 bg-white pl-3.5 pr-16 text-lg text-ink placeholder:text-ink-faint focus:border-sage-400 focus:outline-none"
            placeholder="—"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[15px] font-bold text-ink-soft">{unit}</span>
        </div>
        <button
          type="button"
          onClick={() => bump(1)}
          aria-label={`Increase ${label} by ${step} ${unit}`}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-sage-200 bg-sage-50 text-sage-700 active:bg-sage-100 hover:bg-sage-100"
        >
          <Plus size={20} />
        </button>
      </div>
      {hint && <p className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  )
}

/** Parse a field string. Blank → null. */
export function num(v: string): number | null {
  if (v.trim() === '') return null
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : null
}

// ---------------------------------------------------------------------------
// Segmented control
// ---------------------------------------------------------------------------
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-wood-100 bg-cream p-1">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`rounded-lg font-bold transition-colors ${size === 'sm' ? 'px-2.5 py-1 text-sm' : 'px-3.5 py-2 text-[15px]'} ${
              active ? 'bg-sage-600 text-white shadow-sm' : 'text-ink-soft hover:bg-sage-50'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-[15px] font-bold text-ink">{label}</div>
      {children}
      {hint && <p className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  )
}

export function Select<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="h-12 w-full appearance-none rounded-xl border border-wood-200 bg-white pl-3.5 pr-10 text-[16px] text-ink focus:border-sage-400 focus:outline-none"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
export function Stat({ label, value, unit, sub, emphasis }: { label: string; value: string; unit?: string; sub?: ReactNode; emphasis?: boolean }) {
  return (
    <div className={`rounded-xl px-4 py-3 ${emphasis ? 'bg-sage-600 text-white' : 'bg-sage-50'}`}>
      <div className={`text-sm font-bold ${emphasis ? 'text-sage-50' : 'text-ink-soft'}`}>{label}</div>
      <div className="num mt-0.5 flex items-baseline gap-1.5">
        <span className="text-[28px] font-bold leading-tight">{value}</span>
        {unit && <span className={`text-base font-bold ${emphasis ? 'text-sage-100' : 'text-ink-soft'}`}>{unit}</span>}
      </div>
      {sub && <div className={`num mt-0.5 text-sm ${emphasis ? 'text-sage-100' : 'text-ink-soft'}`}>{sub}</div>}
    </div>
  )
}

export function Warnings({ items, tone = 'amber' }: { items: string[]; tone?: 'amber' | 'rose' }) {
  if (!items.length) return null
  const cls = tone === 'rose' ? 'bg-rose-soft text-rose-ink border-rose-ink/15' : 'bg-amber-soft text-amber-ink border-amber-ink/15'
  return (
    <ul className={`space-y-1.5 rounded-xl border p-4 text-[15px] ${cls}`} role="status">
      {items.map((w) => (
        <li key={w} className="flex gap-2">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span>{w}</span>
        </li>
      ))}
    </ul>
  )
}

export function Steps({ steps }: { steps: string[] }) {
  const [open, setOpen] = useState(true)
  if (!steps.length) return null
  return (
    <div className="rounded-xl border border-wood-100 bg-cream/60">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-3 text-left text-[15px] font-bold text-wood-700">
        Show the math
        <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ol className="num space-y-1.5 px-4 pb-4 text-[15px] text-ink">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sage-100 text-xs font-bold text-sage-700">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function Errors({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <div className="rounded-xl border border-dashed border-wood-200 bg-cream/60 p-4 text-[15px] text-ink-soft">
      <ul className="space-y-1">
        {items.map((e) => (
          <li key={e}>• {e}</li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

export const SUMMARY_FOOTER = 'Clinical decision support only — verify against your institution’s protocols. (New Leaf Nutrition)'

export function CopySummary({ lines, disabled }: { lines: string[]; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={async () => {
        const ok = await copyText([...lines, '', SUMMARY_FOOTER].join('\n'))
        setState(ok ? 'copied' : 'failed')
        setTimeout(() => setState('idle'), 2000)
      }}
      className="inline-flex h-12 items-center gap-2 rounded-xl bg-sage-600 px-5 font-bold text-white hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {state === 'copied' ? <Check size={18} /> : <Copy size={18} />}
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy summary'}
    </button>
  )
}

export function ResetButton({ onReset }: { onReset: () => void }) {
  return (
    <button
      type="button"
      onClick={onReset}
      className="inline-flex h-12 items-center gap-2 rounded-xl border-2 border-wood-400 bg-paper px-5 font-bold text-wood-700 hover:bg-wood-100"
    >
      <RotateCcw size={18} />
      Clear / Reset Patient
    </button>
  )
}

export function NoPhiNotice() {
  return (
    <p className="text-sm text-ink-soft">
      Numbers only. Nothing you enter is saved, sent or stored — it disappears when you reset, leave this page or close the app. Never enter
      names, dates of birth, MRNs or other identifiers.
    </p>
  )
}
