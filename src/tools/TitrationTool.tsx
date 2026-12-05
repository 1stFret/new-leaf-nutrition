import { useState } from 'react'
import { Card, Errors, NumberField, Stat, Steps, Warnings, num } from '../components/ui'
import { calcTitration } from '../lib/calculators'
import { FORMULA_PRESETS } from '../lib/clinicalData'
import { fmt } from '../lib/units'
import { FormulaPicker, formulaFieldsFor, type FormulaFields } from './FormulaPicker'
import { ToolShell } from './shared'

const DEFAULTS = { start: '20', goal: '', step: '10', interval: '4', hours: '24' }

function hourLabel(h: number): string {
  return h === 0 ? 'Start' : `Hour ${fmt(h, h % 1 ? 1 : 0)}`
}

export default function TitrationTool() {
  const [start, setStart] = useState(DEFAULTS.start)
  const [goal, setGoal] = useState(DEFAULTS.goal)
  const [step, setStep] = useState(DEFAULTS.step)
  const [interval, setStepInterval] = useState(DEFAULTS.interval)
  const [hours, setHours] = useState(DEFAULTS.hours)
  const [formula, setFormula] = useState<FormulaFields>(formulaFieldsFor('osmolite-1-2'))

  const reset = () => {
    setStart(DEFAULTS.start)
    setGoal(DEFAULTS.goal)
    setStep(DEFAULTS.step)
    setStepInterval(DEFAULTS.interval)
    setHours(DEFAULTS.hours)
    setFormula(formulaFieldsFor('osmolite-1-2'))
  }

  const hasFormula = formula.presetId !== 'none' && num(formula.kcalPerMl) != null
  const ready = num(start) != null && num(goal) != null
  const result = ready
    ? calcTitration({
        startRateMlHr: num(start)!,
        goalRateMlHr: num(goal)!,
        stepMlHr: num(step) ?? 0,
        stepIntervalHours: num(interval) ?? 0,
        infusionHours: num(hours) ?? NaN,
        formula: hasFormula
          ? { kcalPerMl: num(formula.kcalPerMl)!, proteinGPerL: num(formula.proteinGPerL) ?? 0, freeWaterMlPerL: num(formula.freeWaterMlPerL) ?? 0 }
          : null,
      })
    : null
  const v = result?.ok ? result.value : null
  const formulaName = FORMULA_PRESETS.find((f) => f.id === formula.presetId)?.name ?? (hasFormula ? `Custom (${formula.kcalPerMl} kcal/mL)` : null)

  const summary = v
    ? [
        'Pump Titration Schedule',
        `Start ${num(start)} mL/hr → goal ${num(goal)} mL/hr, increase ${num(step)} mL/hr every ${num(interval)} h (${num(hours)} h/day infusion)`,
        ...v.schedule.map((s) => `  ${hourLabel(s.startHour)}: ${fmt(s.rateMlHr)} mL/hr`),
        `Time to goal: ${fmt(v.hoursToGoal, 1)} h`,
        `Day-1 volume: ${fmt(v.day1VolumeMl)} mL`,
        formulaName && v.day1Kcal != null ? `Day-1 nutrition (${formulaName}): ${fmt(v.day1Kcal)} kcal, ${fmt(v.day1ProteinG ?? 0, 1)} g protein, ${fmt(v.day1FreeWaterMl ?? 0)} mL free water` : null,
      ].filter((l): l is string => l != null)
    : null

  return (
    <ToolShell
      toolId="titration"
      onReset={reset}
      summary={summary}
      inputs={
        <>
          <Card title="Rates">
            <div className="space-y-5">
              <NumberField label="Starting rate" value={start} onChange={setStart} unit="mL/hr" step={5} />
              <NumberField label="Goal rate" value={goal} onChange={setGoal} unit="mL/hr" step={5} />
              <NumberField label="Step increment" value={step} onChange={setStep} unit="mL/hr" step={5} />
              <NumberField label="Step interval" value={interval} onChange={setStepInterval} unit="hours" step={1} decimals={1} />
              <NumberField label="Infusion hours per day" value={hours} onChange={setHours} unit="hours" step={1} min={1} max={24} hint="24 for continuous feeding." />
            </div>
          </Card>
          <Card title="Formula (for day-1 nutrition)">
            <FormulaPicker value={formula} onChange={setFormula} showCarton={false} allowNone />
          </Card>
        </>
      }
      results={
        <Card title="Schedule">
          {!ready && <Errors items={['Enter a starting and goal rate to build the schedule.']} />}
          {result && !result.ok && <Errors items={result.errors} />}
          {v && result?.ok && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Stat emphasis label="Time to goal" value={fmt(v.hoursToGoal, v.hoursToGoal % 1 ? 1 : 0)} unit="hours" />
                <Stat label="Day-1 volume" value={fmt(v.day1VolumeMl)} unit="mL" sub={`Goal day: ${fmt(v.goalDayVolumeMl)} mL`} />
                {v.day1Kcal != null && <Stat label="Day-1 energy" value={fmt(v.day1Kcal)} unit="kcal" />}
                {v.day1ProteinG != null && hasFormula && <Stat label="Day-1 protein" value={fmt(v.day1ProteinG, 1)} unit="g" sub={`${fmt(v.day1FreeWaterMl ?? 0)} mL free water`} />}
              </div>
              <div className="overflow-hidden rounded-xl border border-wood-100">
                <table className="num w-full text-left text-[15px]">
                  <thead className="bg-wood-100 text-wood-700">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Step</th>
                      <th className="px-4 py-2.5 font-bold">When</th>
                      <th className="px-4 py-2.5 text-right font-bold">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.schedule.map((s) => (
                      <tr key={s.step} className="border-t border-wood-100 odd:bg-paper even:bg-cream/50">
                        <td className="px-4 py-2.5">{s.step}</td>
                        <td className="px-4 py-2.5">{hourLabel(s.startHour)}</td>
                        <td className="px-4 py-2.5 text-right font-bold">
                          {fmt(s.rateMlHr)} <span className="font-normal text-ink-soft">mL/hr</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
