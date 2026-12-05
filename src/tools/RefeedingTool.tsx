import { useState } from 'react'
import { Card, Errors, Field, NumberField, Segmented, Select, Stat, Warnings, num } from '../components/ui'
import { bmiFrom, calcRefeeding, percentWeightChange, type ElectrolyteStatus, type RefeedingStandard, type Severity3, type WeightLossMonths } from '../lib/calculators'
import { fmt, round } from '../lib/units'
import { useSettings } from '../state/settings'
import { HeightToggle, ToolShell, WeightToggle, useHeight, useWeight } from './shared'

const SEV3 = (labels: [string, string, string]): { value: Severity3; label: string }[] => [
  { value: 'none', label: labels[0] },
  { value: 'moderate', label: labels[1] },
  { value: 'significant', label: labels[2] },
]

const RISK_TONE: Record<string, string> = {
  'Not at risk by these criteria': 'bg-sage-50 text-sage-800 border-sage-200',
  'At risk': 'bg-amber-soft text-amber-ink border-amber-ink/20',
  'Moderate risk': 'bg-amber-soft text-amber-ink border-amber-ink/20',
  'High risk': 'bg-rose-soft text-rose-ink border-rose-ink/20',
  'Significant risk': 'bg-rose-soft text-rose-ink border-rose-ink/20',
  'Extremely high risk': 'bg-rose-soft text-rose-ink border-rose-ink/30',
}

export default function RefeedingTool() {
  const { settings } = useSettings()
  const [standard, setStandard] = useState<RefeedingStandard>(settings.refeedingStandard)
  const weight = useWeight()
  const ubw = useWeight()
  const height = useHeight()
  const [months, setMonths] = useState<WeightLossMonths>(3)
  const [days, setDays] = useState('0')
  const [reduced, setReduced] = useState<Severity3>('none')
  const [lytes, setLytes] = useState<ElectrolyteStatus>('normal')
  const [alcohol, setAlcohol] = useState(false)
  const [fat, setFat] = useState<Severity3>('none')
  const [muscle, setMuscle] = useState<Severity3>('none')
  const [comorb, setComorb] = useState<Severity3>('none')
  const [goal, setGoal] = useState('')
  const [startPerKg, setStartPerKg] = useState('')

  const setWeightUnit = (u: typeof weight.unit) => {
    weight.setUnit(u)
    ubw.setUnit(u)
  }
  const reset = () => {
    setStandard(settings.refeedingStandard)
    weight.reset()
    ubw.reset()
    height.reset()
    setMonths(3)
    setDays('0')
    setReduced('none')
    setLytes('normal')
    setAlcohol(false)
    setFat('none')
    setMuscle('none')
    setComorb('none')
    setGoal('')
    setStartPerKg('')
  }

  const bmi = weight.kg != null && height.cm != null && height.cm > 0 ? round(bmiFrom(weight.kg, height.cm), 1) : null
  const wl = weight.kg != null && ubw.kg != null && ubw.kg > 0 ? round(percentWeightChange(weight.kg, ubw.kg), 1) : null

  const ready = weight.kg != null
  const result = ready
    ? calcRefeeding({
        standard,
        weightKg: weight.kg!,
        bmi,
        weightLossPct: wl,
        weightLossMonths: months,
        daysLittleOrNoIntake: num(days) ?? 0,
        reducedIntake: reduced,
        electrolytes: lytes,
        alcoholOrDrugs: alcohol,
        fatLoss: fat,
        muscleLoss: muscle,
        comorbidity: comorb,
        goalKcal: num(goal),
        startKcalPerKg: num(startPerKg),
      })
    : null
  const v = result?.ok ? result.value : null

  const summary = v
    ? [
        `Refeeding Risk (${v.standard === 'ASPEN' ? 'ASPEN 2020' : 'NICE CG32'})`,
        `Risk: ${v.risk}`,
        ...(v.criteriaMet.length ? ['Criteria met:', ...v.criteriaMet.map((c) => `  • ${c}`)] : []),
        v.startKcal != null && v.startKcalPerKg != null ? `Day-1 energy: ${fmt(v.startKcal)} kcal (${fmt(v.startKcalPerKg, 1)} kcal/kg × ${fmt(weight.kg!, 1)} kg)` : null,
        v.startKcal != null && v.startKcalPerKg == null ? `Days 1–2 energy: ${fmt(v.startKcal)} kcal (≤50% of goal)` : null,
        ...(v.advancement.length ? ['Advancement:', ...v.advancement.map((d) => `  ${d.label}: ${fmt(d.kcal)} kcal`)] : []),
        v.advancementNote,
        `Source: ${v.source}`,
      ].filter((l): l is string => l != null)
    : null

  const range = v?.startRangeKcalPerKg

  return (
    <ToolShell
      toolId="refeeding"
      onReset={reset}
      summary={summary}
      headerExtra={
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[15px] font-bold text-ink">Criteria:</span>
          <Segmented label="Refeeding standard" value={standard} onChange={setStandard} options={[{ value: 'ASPEN', label: 'ASPEN 2020' }, { value: 'NICE', label: 'NICE CG32' }]} />
          <span className="text-sm text-ink-faint">Default set in Settings</span>
        </div>
      }
      inputs={
        <>
          <Card title="Anthropometrics">
            <div className="space-y-5">
              <NumberField label="Current weight" value={weight.value} onChange={weight.setValue} unit={weight.unit} step={0.5} decimals={1} unitToggle={<WeightToggle unit={weight.unit} onChange={setWeightUnit} />} />
              <NumberField
                label="Height"
                optional
                value={height.value}
                onChange={height.setValue}
                unit={height.unit}
                step={1}
                decimals={1}
                unitToggle={<HeightToggle unit={height.unit} onChange={height.setUnit} />}
                hint={bmi != null ? <span className="num">BMI {fmt(bmi, 1)} kg/m²</span> : 'Needed for the BMI criterion.'}
              />
              <NumberField
                label="Usual body weight (UBW)"
                optional
                value={ubw.value}
                onChange={ubw.setValue}
                unit={ubw.unit}
                step={0.5}
                decimals={1}
                hint={wl != null ? <span className="num">{wl >= 0 ? `${fmt(wl, 1)}% loss` : `${fmt(-wl, 1)}% gain`}</span> : 'Needed for the weight-loss criterion.'}
              />
              <Field label="Weight loss timeframe">
                <Segmented label="Weight loss timeframe" value={months} onChange={setMonths} options={[{ value: 1, label: '1 mo' }, { value: 3, label: '3 mo' }, { value: 6, label: '6 mo' }, { value: 12, label: '12 mo' }]} />
              </Field>
            </div>
          </Card>
          <Card title="Intake & labs">
            <div className="space-y-5">
              <NumberField label="Little or no intake" value={days} onChange={setDays} unit="days" step={1} />
              {standard === 'ASPEN' && (
                <Select
                  label="Reduced (partial) intake"
                  value={reduced}
                  onChange={setReduced}
                  options={[
                    { value: 'none', label: 'Not reduced / not applicable' },
                    { value: 'moderate', label: 'Moderate: <75% of needs >7 days (acute) or >1 month' },
                    { value: 'significant', label: 'Significant: <50% of needs >5 days (acute) or ≥1 month' },
                  ]}
                />
              )}
              <Select
                label="Pre-feeding potassium / phosphorus / magnesium"
                value={lytes}
                onChange={setLytes}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'mildlyLow', label: 'Minimally low, or recently low needing single-dose repletion' },
                  { value: 'significantlyLow', label: 'Moderately–significantly low, or needing multiple-dose repletion' },
                ]}
              />
              {standard === 'NICE' && (
                <Field label="History of alcohol misuse or drugs (insulin, chemotherapy, antacids, diuretics)">
                  <Segmented label="Alcohol or drug history" value={alcohol ? 'yes' : 'no'} onChange={(x) => setAlcohol(x === 'yes')} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} />
                </Field>
              )}
            </div>
          </Card>
          {standard === 'ASPEN' && (
            <Card title="Physical findings & comorbidities">
              <div className="space-y-5">
                <Field label="Loss of subcutaneous fat">
                  <Segmented label="Loss of subcutaneous fat" value={fat} onChange={setFat} options={SEV3(['None', 'Moderate', 'Severe'])} />
                </Field>
                <Field label="Loss of muscle mass">
                  <Segmented label="Loss of muscle mass" value={muscle} onChange={setMuscle} options={SEV3(['None', 'Mild–moderate', 'Severe'])} />
                </Field>
                <Field label="Higher-risk comorbidities" hint="e.g. AIDS, chronic alcohol or drug use, dysphagia, eating disorders, malabsorption, cancer, post-bariatric surgery.">
                  <Segmented label="Higher-risk comorbidities" value={comorb} onChange={setComorb} options={SEV3(['None', 'Moderate', 'Severe'])} />
                </Field>
              </div>
            </Card>
          )}
          <Card title="Starting plan">
            <div className="space-y-5">
              <NumberField label="Full energy goal" optional value={goal} onChange={setGoal} unit="kcal" step={50} hint="Adds an advancement plan." />
              {range && (
                <NumberField
                  label="Day-1 energy"
                  value={startPerKg === '' ? String(v?.startKcalPerKg ?? '') : startPerKg}
                  onChange={setStartPerKg}
                  unit="kcal/kg"
                  step={1}
                  min={range[0]}
                  max={range[1]}
                  hint={`${standard === 'ASPEN' ? 'ASPEN range' : 'NICE maximum'}: ${range[0] > 0 ? `${range[0]}–` : 'up to '}${range[1]} kcal/kg. Defaults to the most conservative value.`}
                />
              )}
            </div>
          </Card>
        </>
      }
      results={
        <Card title="Risk & initiation">
          {!ready && <Errors items={['Enter a current weight to screen for risk.']} />}
          {result && !result.ok && <Errors items={result.errors} />}
          {v && result?.ok && (
            <div className="space-y-4">
              <div className={`rounded-xl border px-4 py-3 ${RISK_TONE[v.risk]}`}>
                <div className="text-sm font-bold opacity-80">{v.standard === 'ASPEN' ? 'ASPEN 2020' : 'NICE CG32'}</div>
                <div className="font-display text-[26px] font-semibold leading-tight">{v.risk}</div>
              </div>
              {v.criteriaMet.length > 0 && (
                <ul className="space-y-1 text-[15px]">
                  {v.criteriaMet.map((c) => (
                    <li key={c} className="flex gap-2">
                      <span className="text-wood-500">•</span>
                      {c}
                    </li>
                  ))}
                </ul>
              )}
              {v.startKcal != null && (
                <Stat
                  emphasis
                  label={v.startKcalPerKg != null ? 'Day-1 energy' : 'Days 1–2 energy (≤50%)'}
                  value={fmt(v.startKcal)}
                  unit="kcal"
                  sub={v.startKcalPerKg != null ? `${fmt(v.startKcalPerKg, 1)} kcal/kg × ${fmt(weight.kg!, 1)} kg` : 'Half of the full energy goal'}
                />
              )}
              {v.advancementNote && <p className="text-[15px] text-ink">{v.advancementNote}</p>}
              {v.advancement.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-wood-100">
                  <table className="num w-full text-left text-[15px]">
                    <thead className="bg-wood-100 text-wood-700">
                      <tr>
                        <th className="px-4 py-2.5 font-bold">Advancement</th>
                        <th className="px-4 py-2.5 text-right font-bold">Energy</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.advancement.map((d) => (
                        <tr key={d.label} className="border-t border-wood-100 odd:bg-paper even:bg-cream/50">
                          <td className="px-4 py-2.5">{d.label}</td>
                          <td className="px-4 py-2.5 text-right font-bold">
                            {fmt(d.kcal)} <span className="font-normal text-ink-soft">kcal</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {v.monitoring.length > 0 && (
                <div className="rounded-xl border border-sage-200 bg-sage-50 p-4">
                  <div className="mb-2 font-bold text-sage-800">Monitoring reminders</div>
                  <ul className="space-y-1.5 text-[15px] text-ink">
                    {v.monitoring.map((m) => (
                      <li key={m} className="flex gap-2">
                        <span className="text-sage-600">✓</span>
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Warnings items={result.warnings} />
              <p className="text-sm text-ink-faint">Source: {v.source} Follow your institution’s refeeding protocol.</p>
            </div>
          )}
        </Card>
      }
    />
  )
}
