import { useState } from 'react'
import { Card, Errors, Field, NumberField, Segmented, Stat, Steps, Warnings, num } from '../components/ui'
import { calcTitration, calcTitrationFromTotal, type TitrationStep } from '../lib/calculators'
import { FORMULA_PRESETS } from '../lib/clinicalData'
import { fmt } from '../lib/units'
import { FormulaPicker, formulaFieldsFor, type FormulaFields } from './FormulaPicker'
import { ToolShell } from './shared'

type SolveFor = 'start' | 'total'
type TotalUnit = 'mL' | 'kcal'

const DEFAULTS = { start: '20', goal: '', step: '10', interval: '4', hours: '24', total: '', cap: '' }

function hourLabel(h: number): string {
  return h === 0 ? 'Start' : `Hour ${fmt(h, h % 1 ? 1 : 0)}`
}

function ScheduleTable({ schedule, showHours }: { schedule: TitrationStep[]; showHours?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-wood-100">
      <table className="num w-full text-left text-[15px]">
        <thead className="bg-wood-100 text-wood-700">
          <tr>
            <th className="px-4 py-2.5 font-bold">Step</th>
            <th className="px-4 py-2.5 font-bold">When</th>
            {showHours && <th className="px-4 py-2.5 font-bold">Runs</th>}
            <th className="px-4 py-2.5 text-right font-bold">Rate</th>
          </tr>
        </thead>
        <tbody>
          {schedule.map((s) => (
            <tr key={s.step} className="border-t border-wood-100 odd:bg-paper even:bg-cream/50">
              <td className="px-4 py-2.5">{s.step}</td>
              <td className="px-4 py-2.5">{hourLabel(s.startHour)}</td>
              {showHours && <td className="px-4 py-2.5">{fmt(s.hoursOnDay1, s.hoursOnDay1 % 1 ? 1 : 0)} h</td>}
              <td className="px-4 py-2.5 text-right font-bold">
                {fmt(s.rateMlHr)} <span className="font-normal text-ink-soft">mL/hr</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function TitrationTool() {
  const [solveFor, setSolveFor] = useState<SolveFor>('start')
  // Shared
  const [step, setStep] = useState(DEFAULTS.step)
  const [interval, setStepInterval] = useState(DEFAULTS.interval)
  const [hours, setHours] = useState(DEFAULTS.hours)
  const [formula, setFormula] = useState<FormulaFields>(formulaFieldsFor('osmolite-1-2'))
  // "Start rate" mode
  const [start, setStart] = useState(DEFAULTS.start)
  const [goal, setGoal] = useState(DEFAULTS.goal)
  // "Day-1 total" mode
  const [total, setTotal] = useState(DEFAULTS.total)
  const [totalUnit, setTotalUnit] = useState<TotalUnit>('mL')
  const [cap, setCap] = useState(DEFAULTS.cap)
  const [rounding, setRounding] = useState<1 | 5>(5)

  const reset = () => {
    setStep(DEFAULTS.step)
    setStepInterval(DEFAULTS.interval)
    setHours(DEFAULTS.hours)
    setFormula(formulaFieldsFor('osmolite-1-2'))
    setStart(DEFAULTS.start)
    setGoal(DEFAULTS.goal)
    setTotal(DEFAULTS.total)
    setTotalUnit('mL')
    setCap(DEFAULTS.cap)
    setRounding(5)
  }

  const hasFormula = formula.presetId !== 'none' && num(formula.kcalPerMl) != null
  const formulaValues = hasFormula
    ? { kcalPerMl: num(formula.kcalPerMl)!, proteinGPerL: num(formula.proteinGPerL) ?? 0, freeWaterMlPerL: num(formula.freeWaterMlPerL) ?? 0 }
    : null
  const formulaName = FORMULA_PRESETS.find((f) => f.id === formula.presetId)?.name ?? (hasFormula ? `Custom (${formula.kcalPerMl} kcal/mL)` : null)

  // ---------------- "Start rate" mode (original) ----------------
  const fwdReady = solveFor === 'start' && num(start) != null && num(goal) != null
  const fwd = fwdReady
    ? calcTitration({
        startRateMlHr: num(start)!,
        goalRateMlHr: num(goal)!,
        stepMlHr: num(step) ?? 0,
        stepIntervalHours: num(interval) ?? 0,
        infusionHours: num(hours) ?? NaN,
        formula: formulaValues,
      })
    : null
  const fv = fwd?.ok ? fwd.value : null

  // ---------------- "Day-1 total" mode (new) ----------------
  const kcalMode = totalUnit === 'kcal'
  const totalNum = num(total)
  const needsFormulaForKcal = kcalMode && !hasFormula
  const targetMl = totalNum == null ? null : kcalMode ? (formulaValues ? totalNum / formulaValues.kcalPerMl : null) : totalNum
  const back =
    solveFor === 'total' && targetMl != null
      ? calcTitrationFromTotal({
          targetVolumeMl: targetMl,
          infusionHours: num(hours) ?? NaN,
          stepMlHr: num(step) ?? 0,
          stepIntervalHours: num(interval) ?? 0,
          capMlHr: num(cap),
          roundingMlHr: rounding,
          formula: formulaValues,
        })
      : null
  const bv = back?.ok ? back.value : null
  const backSteps =
    bv && kcalMode && formulaValues && totalNum != null
      ? [`Target volume = ${fmt(totalNum)} kcal ÷ ${fmt(formulaValues.kcalPerMl, 2)} kcal/mL = ${fmt(bv.targetVolumeMl)} mL`, ...bv.steps]
      : bv?.steps ?? []

  // ---------------- Summary ----------------
  let summary: string[] | null = null
  if (solveFor === 'start' && fv) {
    summary = [
      'Pump Titration Schedule',
      `Start ${num(start)} mL/hr → goal ${num(goal)} mL/hr, increase ${num(step)} mL/hr every ${num(interval)} h (${num(hours)} h/day infusion)`,
      ...fv.schedule.map((s) => `  ${hourLabel(s.startHour)}: ${fmt(s.rateMlHr)} mL/hr`),
      `Time to goal: ${fmt(fv.hoursToGoal, 1)} h`,
      `Day-1 volume: ${fmt(fv.day1VolumeMl)} mL`,
      formulaName && fv.day1Kcal != null ? `Day-1 nutrition (${formulaName}): ${fmt(fv.day1Kcal)} kcal, ${fmt(fv.day1ProteinG ?? 0, 1)} g protein, ${fmt(fv.day1FreeWaterMl ?? 0)} mL free water` : null,
    ].filter((l): l is string => l != null)
  } else if (solveFor === 'total' && bv) {
    summary = [
      'Pump Titration Schedule (solved from day-1 total)',
      `Target: ${kcalMode ? `${fmt(totalNum ?? 0)} kcal (${fmt(bv.targetVolumeMl)} mL)` : `${fmt(bv.targetVolumeMl)} mL`} over ${num(hours)} h, +${num(step)} mL/hr every ${num(interval)} h${num(cap) != null ? `, max ${num(cap)} mL/hr` : ''}`,
      ...bv.schedule.map((s) => `  ${hourLabel(s.startHour)}: ${fmt(s.rateMlHr)} mL/hr for ${fmt(s.hoursOnDay1, s.hoursOnDay1 % 1 ? 1 : 0)} h`),
      `Start ${fmt(bv.startRateMlHr)} mL/hr → end ${fmt(bv.endRateMlHr)} mL/hr`,
      `Day-1 volume: ${fmt(bv.actualVolumeMl)} mL (${bv.differenceMl === 0 ? 'on target' : `${fmt(Math.abs(bv.differenceMl))} mL ${bv.differenceMl < 0 ? 'below' : 'above'} target`})`,
      formulaName && bv.day1Kcal != null ? `Day-1 nutrition (${formulaName}): ${fmt(bv.day1Kcal)} kcal, ${fmt(bv.day1ProteinG ?? 0, 1)} g protein, ${fmt(bv.day1FreeWaterMl ?? 0)} mL free water` : null,
    ].filter((l): l is string => l != null)
  }

  const sharedFields = (
    <>
      <NumberField label="Step increment" value={step} onChange={setStep} unit="mL/hr" step={5} />
      <NumberField label="Step interval" value={interval} onChange={setStepInterval} unit="hours" step={1} decimals={1} />
      <NumberField label="Infusion hours per day" value={hours} onChange={setHours} unit="hours" step={1} min={1} max={24} hint="24 for continuous feeding." />
    </>
  )

  return (
    <ToolShell
      toolId="titration"
      onReset={reset}
      summary={summary}
      headerExtra={
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[15px] font-bold text-ink">Solve for:</span>
          <Segmented
            label="Solve for"
            value={solveFor}
            onChange={setSolveFor}
            options={[
              { value: 'start', label: 'Start rate' },
              { value: 'total', label: 'Day-1 total' },
            ]}
          />
          <span className="text-sm text-ink-faint">
            {solveFor === 'start' ? 'Enter start and goal rates; get the day-1 total.' : 'Enter the day-1 total you want; get the start and end rates.'}
          </span>
        </div>
      }
      inputs={
        <>
          {solveFor === 'start' ? (
            <Card title="Rates">
              <div className="space-y-5">
                <NumberField label="Starting rate" value={start} onChange={setStart} unit="mL/hr" step={5} />
                <NumberField label="Goal rate" value={goal} onChange={setGoal} unit="mL/hr" step={5} />
                {sharedFields}
              </div>
            </Card>
          ) : (
            <Card title="Day-1 target">
              <div className="space-y-5">
                <NumberField
                  label="Day-1 total"
                  value={total}
                  onChange={setTotal}
                  unit={totalUnit}
                  step={totalUnit === 'mL' ? 50 : 50}
                  unitToggle={<Segmented size="sm" label="Total unit" value={totalUnit} onChange={setTotalUnit} options={[{ value: 'mL', label: 'mL' }, { value: 'kcal', label: 'kcal' }]} />}
                  hint={kcalMode ? 'Uses the formula below to convert kcal to mL.' : undefined}
                />
                {sharedFields}
                <NumberField label="Don’t go above" optional value={cap} onChange={setCap} unit="mL/hr" step={5} hint="Usually the goal rate. Leave blank to keep climbing all day." />
                <Field label="Round start rate to">
                  <Segmented label="Round start rate to" value={rounding} onChange={setRounding} options={[{ value: 5, label: '5 mL/hr' }, { value: 1, label: '1 mL/hr' }]} />
                </Field>
              </div>
            </Card>
          )}
          <Card title={solveFor === 'total' && kcalMode ? 'Formula (needed for kcal)' : 'Formula (for day-1 nutrition)'}>
            <FormulaPicker value={formula} onChange={setFormula} showCarton={false} allowNone={!(solveFor === 'total' && kcalMode)} />
          </Card>
        </>
      }
      results={
        <Card title="Schedule">
          {solveFor === 'start' ? (
            <>
              {!fwdReady && <Errors items={['Enter a starting and goal rate to build the schedule.']} />}
              {fwd && !fwd.ok && <Errors items={fwd.errors} />}
              {fv && fwd?.ok && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Stat emphasis label="Time to goal" value={fmt(fv.hoursToGoal, fv.hoursToGoal % 1 ? 1 : 0)} unit="hours" />
                    <Stat label="Day-1 volume" value={fmt(fv.day1VolumeMl)} unit="mL" sub={`Goal day: ${fmt(fv.goalDayVolumeMl)} mL`} />
                    {fv.day1Kcal != null && <Stat label="Day-1 energy" value={fmt(fv.day1Kcal)} unit="kcal" />}
                    {fv.day1ProteinG != null && hasFormula && <Stat label="Day-1 protein" value={fmt(fv.day1ProteinG, 1)} unit="g" sub={`${fmt(fv.day1FreeWaterMl ?? 0)} mL free water`} />}
                  </div>
                  <ScheduleTable schedule={fv.schedule} />
                  <Warnings items={fwd.warnings} />
                  <Steps steps={fv.steps} />
                </div>
              )}
            </>
          ) : (
            <>
              {totalNum == null && <Errors items={['Enter the day-1 total you want to reach.']} />}
              {totalNum != null && needsFormulaForKcal && <Errors items={['Pick a formula (or enter its kcal/mL) to convert kcal to mL.']} />}
              {back && !back.ok && <Errors items={back.errors} />}
              {bv && back?.ok && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Stat emphasis label="Start rate" value={fmt(bv.startRateMlHr)} unit="mL/hr" sub={`exact: ${fmt(bv.exactStartMlHr, 1)}`} />
                    <Stat emphasis label="End rate" value={fmt(bv.endRateMlHr)} unit="mL/hr" sub={bv.capReached ? `cap reached at ${hourLabel(bv.hourOfLastIncrease).toLowerCase()}` : `from ${hourLabel(bv.hourOfLastIncrease).toLowerCase()}`} />
                    <Stat
                      label="Day-1 volume"
                      value={fmt(bv.actualVolumeMl)}
                      unit="mL"
                      sub={bv.differenceMl === 0 ? 'exactly on target' : `${fmt(Math.abs(bv.differenceMl))} mL ${bv.differenceMl < 0 ? 'below' : 'above'} ${fmt(bv.targetVolumeMl)}`}
                    />
                    <Stat label="Average rate" value={fmt(bv.averageRateMlHr, 1)} unit="mL/hr" sub="total ÷ hours" />
                    {bv.day1Kcal != null && <Stat label="Day-1 energy" value={fmt(bv.day1Kcal)} unit="kcal" sub={kcalMode && totalNum != null ? `target ${fmt(totalNum)} kcal` : undefined} />}
                    {bv.day1ProteinG != null && hasFormula && <Stat label="Day-1 protein" value={fmt(bv.day1ProteinG, 1)} unit="g" sub={`${fmt(bv.day1FreeWaterMl ?? 0)} mL free water`} />}
                  </div>
                  <ScheduleTable schedule={bv.schedule} showHours />
                  {bv.alternative && (
                    <p className="num text-[15px] text-ink-soft">
                      Other option: start at {fmt(bv.alternative.startRateMlHr)} mL/hr for {fmt(bv.alternative.volumeMl)} mL on day 1.
                    </p>
                  )}
                  <Warnings items={back.warnings} />
                  <Steps steps={backSteps} />
                </div>
              )}
            </>
          )}
        </Card>
      }
    />
  )
}
