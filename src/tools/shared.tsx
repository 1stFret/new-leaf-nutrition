import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Star } from 'lucide-react'
import { CopySummary, NoPhiNotice, ResetButton, Segmented } from '../components/ui'
import { useSettings } from '../state/settings'
import { fromCm, fromKg, fromMl, round, toCm, toKg, toMl, type HeightUnit, type VolumeUnit, type WeightUnit } from '../lib/units'
import { TOOLS } from './registry'

// ---------------------------------------------------------------------------
// Unit-aware field state. The string holds what the user typed in the chosen
// unit; switching units converts the current value so nothing is lost.
// ---------------------------------------------------------------------------
function convertString(v: string, convert: (n: number) => number, decimals: number): string {
  const n = parseFloat(v)
  return Number.isFinite(n) ? String(round(convert(n), decimals)) : v
}

export function useWeight(initial = '') {
  const { settings } = useSettings()
  const [value, setValue] = useState(initial)
  const [unit, setUnitRaw] = useState<WeightUnit>(settings.weightUnit)
  const setUnit = (u: WeightUnit) => {
    if (u === unit) return
    setValue((v) => convertString(v, (n) => fromKg(toKg(n, unit), u), 1))
    setUnitRaw(u)
  }
  const n = parseFloat(value)
  const kg = Number.isFinite(n) ? toKg(n, unit) : null
  return { value, setValue, unit, setUnit, kg, reset: () => setValue(initial) }
}

export function useHeight(initial = '') {
  const { settings } = useSettings()
  const [value, setValue] = useState(initial)
  const [unit, setUnitRaw] = useState<HeightUnit>(settings.heightUnit)
  const setUnit = (u: HeightUnit) => {
    if (u === unit) return
    setValue((v) => convertString(v, (n) => fromCm(toCm(n, unit), u), 1))
    setUnitRaw(u)
  }
  const n = parseFloat(value)
  const cm = Number.isFinite(n) ? toCm(n, unit) : null
  return { value, setValue, unit, setUnit, cm, reset: () => setValue(initial) }
}

export function useVolume(initial = '') {
  const { settings } = useSettings()
  const [value, setValue] = useState(initial)
  const [unit, setUnitRaw] = useState<VolumeUnit>(settings.volumeUnit)
  const setUnit = (u: VolumeUnit) => {
    if (u === unit) return
    setValue((v) => convertString(v, (n) => fromMl(toMl(n, unit), u), u === 'mL' ? 0 : 1))
    setUnitRaw(u)
  }
  const n = parseFloat(value)
  const ml = Number.isFinite(n) ? toMl(n, unit) : null
  return { value, setValue, unit, setUnit, ml, reset: () => setValue(initial) }
}

export function WeightToggle({ unit, onChange }: { unit: WeightUnit; onChange: (u: WeightUnit) => void }) {
  return <Segmented size="sm" label="Weight unit" value={unit} onChange={onChange} options={[{ value: 'kg', label: 'kg' }, { value: 'lbs', label: 'lbs' }]} />
}
export function HeightToggle({ unit, onChange }: { unit: HeightUnit; onChange: (u: HeightUnit) => void }) {
  return <Segmented size="sm" label="Height unit" value={unit} onChange={onChange} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
}
export function VolumeToggle({ unit, onChange }: { unit: VolumeUnit; onChange: (u: VolumeUnit) => void }) {
  return <Segmented size="sm" label="Volume unit" value={unit} onChange={onChange} options={[{ value: 'mL', label: 'mL' }, { value: 'fl oz', label: 'fl oz' }]} />
}

// ---------------------------------------------------------------------------
// Tool page shell: header, pin, two-column layout, actions and disclaimer.
// ---------------------------------------------------------------------------
export function ToolShell({
  toolId,
  inputs,
  results,
  summary,
  onReset,
  headerExtra,
}: {
  toolId: string
  inputs: ReactNode
  results: ReactNode
  summary: string[] | null
  onReset: () => void
  headerExtra?: ReactNode
}) {
  const tool = TOOLS.find((t) => t.id === toolId)!
  const { settings, togglePin } = useSettings()
  const pinned = settings.pinnedTools.includes(toolId)
  return (
    <div className="space-y-5">
      <div>
        <Link to="/tools" className="inline-flex items-center gap-1.5 text-[15px] font-bold text-sage-700 hover:underline">
          <ArrowLeft size={18} /> All tools
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-wood-500">{tool.category}</div>
            <h1 className="mt-0.5 text-[28px] font-semibold leading-tight sm:text-[32px]">{tool.name}</h1>
            <p className="mt-1 max-w-2xl text-ink-soft">{tool.description}</p>
          </div>
          <button
            type="button"
            onClick={() => togglePin(toolId)}
            aria-pressed={pinned}
            className={`inline-flex h-11 items-center gap-2 rounded-xl border px-4 font-bold ${
              pinned ? 'border-wood-400 bg-wood-100 text-wood-700' : 'border-wood-200 bg-paper text-ink-soft hover:bg-wood-100'
            }`}
          >
            <Star size={18} className={pinned ? 'fill-wood-500 text-wood-500' : ''} />
            {pinned ? 'Pinned' : 'Pin'}
          </button>
        </div>
        {headerExtra && <div className="mt-4">{headerExtra}</div>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <form className="space-y-5" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {inputs}
        </form>
        <div className="space-y-5">
          {results}
          <div className="flex flex-wrap gap-3">
            <CopySummary lines={summary ?? []} disabled={!summary} />
            <ResetButton onReset={onReset} />
          </div>
          <NoPhiNotice />
        </div>
      </div>
    </div>
  )
}
