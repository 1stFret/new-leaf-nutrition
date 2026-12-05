import { FORMULA_PRESETS } from '../lib/clinicalData'
import { NumberField, Select } from '../components/ui'

export interface FormulaFields {
  presetId: string
  kcalPerMl: string
  proteinGPerL: string
  freeWaterMlPerL: string
  cartonMl: string
}

export const CUSTOM_ID = 'custom'

export function formulaFieldsFor(presetId: string): FormulaFields {
  const p = FORMULA_PRESETS.find((f) => f.id === presetId)
  if (!p) return { presetId: CUSTOM_ID, kcalPerMl: '', proteinGPerL: '', freeWaterMlPerL: '', cartonMl: '237' }
  return {
    presetId: p.id,
    kcalPerMl: String(p.kcalPerMl),
    proteinGPerL: String(p.proteinGPerL),
    freeWaterMlPerL: String(p.freeWaterMlPerL),
    cartonMl: String(p.cartonMl),
  }
}

export function FormulaPicker({
  value,
  onChange,
  showCarton = true,
  allowNone = false,
}: {
  value: FormulaFields
  onChange: (f: FormulaFields) => void
  showCarton?: boolean
  allowNone?: boolean
}) {
  const preset = FORMULA_PRESETS.find((f) => f.id === value.presetId)
  const edit = (patch: Partial<FormulaFields>) => onChange({ ...value, ...patch, presetId: CUSTOM_ID })
  const options = [
    ...(allowNone ? [{ value: 'none', label: 'No formula (volume only)' }] : []),
    ...FORMULA_PRESETS.map((f) => ({ value: f.id, label: `${f.name} — ${f.category}` })),
    { value: CUSTOM_ID, label: 'Custom / edited values' },
  ]
  return (
    <div className="space-y-5">
      <Select
        label="Formula"
        value={value.presetId}
        onChange={(id) => onChange(id === 'none' ? { ...formulaFieldsFor(CUSTOM_ID), presetId: 'none' } : id === CUSTOM_ID ? { ...value, presetId: CUSTOM_ID } : formulaFieldsFor(id))}
        options={options}
      />
      {preset && (
        <p className="-mt-2 text-sm text-ink-soft">
          Preset values — verify against the current product label. Source: {preset.source} (checked {preset.checked}).
        </p>
      )}
      {value.presetId !== 'none' && (
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField label="Energy density" value={value.kcalPerMl} onChange={(v) => edit({ kcalPerMl: v })} unit="kcal/mL" step={0.1} decimals={2} />
          <NumberField label="Protein" value={value.proteinGPerL} onChange={(v) => edit({ proteinGPerL: v })} unit="g/L" step={1} decimals={1} />
          <NumberField label="Free water" value={value.freeWaterMlPerL} onChange={(v) => edit({ freeWaterMlPerL: v })} unit="mL/L" step={5} decimals={0} max={1000} />
          {showCarton && <NumberField label="Carton size" value={value.cartonMl} onChange={(v) => edit({ cartonMl: v })} unit="mL" step={1} decimals={0} />}
        </div>
      )}
    </div>
  )
}
