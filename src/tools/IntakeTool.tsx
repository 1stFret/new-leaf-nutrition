import { useState } from 'react'
import { Card, Errors, Field, NumberField, Segmented, Stat, Steps, Warnings, num } from '../components/ui'
import { calcIntake, type WeightLossMonths } from '../lib/calculators'
import { DEFAULT_FLUID_ML_PER_KG, DEFAULT_PROTEIN_G_PER_KG, VENT_GUIDANCE, VENT_LABELS, type VentStatus } from '../lib/clinicalData'
import { fmt } from '../lib/units'
import { useSettings } from '../state/settings'
import { HeightToggle, ToolShell, WeightToggle, useHeight, useWeight } from './shared'

const MONTH_OPTIONS: { value: WeightLossMonths; label: string }[] = [
  { value: 1, label: '1 mo' },
  { value: 3, label: '3 mo' },
  { value: 6, label: '6 mo' },
  { value: 12, label: '12 mo' },
]

export default function IntakeTool() {
  const { settings } = useSettings()
  const weight = useWeight()
  const ubw = useWeight()
  const height = useHeight()
  const [months, setMonths] = useState<WeightLossMonths>(3)
  const [vent, setVentRaw] = useState<VentStatus>('spontaneous')
  const [kcalPerKg, setKcalPerKg] = useState(String(settings.ventKcalPerKg.spontaneous))
  const [protein, setProtein] = useState(String(DEFAULT_PROTEIN_G_PER_KG))
  const [fluid, setFluid] = useState(String(DEFAULT_FLUID_ML_PER_KG))

  // Keep UBW in the same unit as current weight.
  const setWeightUnit = (u: typeof weight.unit) => {
    weight.setUnit(u)
    ubw.setUnit(u)
  }
  const setVent = (v: VentStatus) => {
    setVentRaw(v)
    setKcalPerKg(String(settings.ventKcalPerKg[v]))
  }

  const reset = () => {
    weight.reset()
    ubw.reset()
    height.reset()
    setMonths(3)
    setVentRaw('spontaneous')
    setKcalPerKg(String(settings.ventKcalPerKg.spontaneous))
    setProtein(String(DEFAULT_PROTEIN_G_PER_KG))
    setFluid(String(DEFAULT_FLUID_ML_PER_KG))
  }

  const ready = weight.kg != null
  const result = ready
    ? calcIntake({
        weightKg: weight.kg!,
        heightCm: height.cm,
        ubwKg: ubw.kg,
        weightLossMonths: months,
        ventStatus: vent,
        kcalPerKg: num(kcalPerKg) ?? NaN,
        proteinGPerKg: num(protein) ?? NaN,
        fluidMlPerKg: num(fluid) ?? NaN,
      })
    : null

  const v = result?.ok ? result.value : null
  const summary = v
    ? [
        'Intake & Requirements',
        `Weight basis: ${fmt(weight.kg!, 1)} kg · Respiratory status: ${VENT_LABELS[vent]}`,
        v.bmi != null ? `BMI: ${fmt(v.bmi, 1)} kg/m² (${v.bmiCategory})` : null,
        v.weightChangePct != null
          ? `Weight change vs UBW: ${v.weightChangePct >= 0 ? fmt(v.weightChangePct, 1) + '% loss' : fmt(-v.weightChangePct, 1) + '% gain'} over ${months} mo`
          : null,
        `Energy: ${fmt(v.kcal)} kcal/day (${num(kcalPerKg)} kcal/kg)`,
        `Protein: ${fmt(v.proteinG)} g/day (${num(protein)} g/kg)`,
        `Fluid: ${fmt(v.fluidMl)} mL/day (${num(fluid)} mL/kg)`,
      ].filter((l): l is string => l != null)
    : null

  return (
    <ToolShell
      toolId="intake"
      onReset={reset}
      summary={summary}
      inputs={
        <>
          <Card title="Body measurements">
            <div className="space-y-5">
              <NumberField label="Current weight" value={weight.value} onChange={weight.setValue} unit={weight.unit} step={0.5} decimals={1} unitToggle={<WeightToggle unit={weight.unit} onChange={setWeightUnit} />} />
              <NumberField label="Height" optional value={height.value} onChange={height.setValue} unit={height.unit} step={1} decimals={1} unitToggle={<HeightToggle unit={height.unit} onChange={height.setUnit} />} hint="Used for BMI." />
              <NumberField label="Usual body weight (UBW)" optional value={ubw.value} onChange={ubw.setValue} unit={ubw.unit} step={0.5} decimals={1} hint="Used for % unintentional weight loss." />
              <Field label="Weight change timeframe">
                <Segmented label="Weight change timeframe" value={months} onChange={setMonths} options={MONTH_OPTIONS} />
              </Field>
            </div>
          </Card>
          <Card title="Respiratory status">
            <Segmented
              label="Respiratory status"
              value={vent}
              onChange={setVent}
              options={(Object.keys(VENT_LABELS) as VentStatus[]).map((k) => ({ value: k, label: VENT_LABELS[k] }))}
            />
            <p className="mt-3 text-[15px] text-ink-soft">{VENT_GUIDANCE[vent]}</p>
            <p className="mt-2 text-sm text-ink-faint">Choosing a status sets the kcal/kg default below (change defaults in Settings).</p>
          </Card>
          <Card title="Targets per kg">
            <div className="space-y-5">
              <NumberField label="Energy" value={kcalPerKg} onChange={setKcalPerKg} unit="kcal/kg" step={1} decimals={1} />
              <NumberField label="Protein" value={protein} onChange={setProtein} unit="g/kg" step={0.1} decimals={2} />
              <NumberField label="Fluid" value={fluid} onChange={setFluid} unit="mL/kg" step={5} decimals={0} />
            </div>
          </Card>
        </>
      }
      results={
        <Card title="Results">
          {!ready && <Errors items={['Enter a current weight to see results.']} />}
          {result && !result.ok && <Errors items={result.errors} />}
          {v && result?.ok && (
            <div className="space-y-4">
              <Stat emphasis label="Energy" value={fmt(v.kcal)} unit="kcal/day" />
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Protein" value={fmt(v.proteinG)} unit="g/day" />
                <Stat label="Fluid" value={fmt(v.fluidMl)} unit="mL/day" />
                <Stat label="BMI" value={v.bmi != null ? fmt(v.bmi, 1) : '—'} unit={v.bmi != null ? 'kg/m²' : undefined} sub={v.bmiCategory ?? 'Add height'} />
                <Stat
                  label="Weight change"
                  value={v.weightChangePct != null ? fmt(Math.abs(v.weightChangePct), 1) : '—'}
                  unit={v.weightChangePct != null ? '%' : undefined}
                  sub={v.weightChangePct == null ? 'Add UBW' : v.weightChangePct >= 0 ? `loss over ${months} mo` : `gain over ${months} mo`}
                />
              </div>
              <Warnings items={result.warnings} />
              <Steps steps={v.steps} />
            </div>
          )}
        </Card>
      }
    />
  )
}
