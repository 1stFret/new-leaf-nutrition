import { useState } from 'react'
import { Card, Errors, Field, NumberField, Segmented, Stat, Steps, Warnings, num } from '../components/ui'
import { calcTubeFeed, type DeliveryMode, type FlushSchedule } from '../lib/calculators'
import { FORMULA_PRESETS } from '../lib/clinicalData'
import { fmt } from '../lib/units'
import { useSettings } from '../state/settings'
import { FormulaPicker, formulaFieldsFor, type FormulaFields } from './FormulaPicker'
import { ToolShell } from './shared'

const DEFAULT_FORMULA = 'osmolite-1-2'

export default function TubeFeedTool() {
  const { settings } = useSettings()
  const [formula, setFormula] = useState<FormulaFields>(formulaFieldsFor(DEFAULT_FORMULA))
  const [goalKcal, setGoalKcal] = useState('')
  const [goalProtein, setGoalProtein] = useState('')
  const [goalFluid, setGoalFluid] = useState('')
  const [mode, setMode] = useState<DeliveryMode>('continuous')
  const [cyclicHours, setCyclicHours] = useState('12')
  const [feeds, setFeeds] = useState('5')
  const [packets, setPackets] = useState('0')
  const [modProtein, setModProtein] = useState('15')
  const [modKcal, setModKcal] = useState('60')
  const [flush, setFlush] = useState<FlushSchedule>('q4h')
  const [pumpRounding, setPumpRounding] = useState<1 | 5>(settings.pumpRoundingMlHr)
  const [bolusRounding, setBolusRounding] = useState<'exact' | 'carton'>(settings.bolusRounding)

  const reset = () => {
    setFormula(formulaFieldsFor(DEFAULT_FORMULA))
    setGoalKcal('')
    setGoalProtein('')
    setGoalFluid('')
    setMode('continuous')
    setCyclicHours('12')
    setFeeds('5')
    setPackets('0')
    setModProtein('15')
    setModKcal('60')
    setFlush('q4h')
    setPumpRounding(settings.pumpRoundingMlHr)
    setBolusRounding(settings.bolusRounding)
  }

  const setModeSafe = (m: DeliveryMode) => {
    setMode(m)
    if (m !== 'bolus' && flush === 'perFeed') setFlush('q4h')
  }

  const ready = num(goalKcal) != null
  const result = ready
    ? calcTubeFeed({
        formula: {
          kcalPerMl: num(formula.kcalPerMl) ?? NaN,
          proteinGPerL: num(formula.proteinGPerL) ?? NaN,
          freeWaterMlPerL: num(formula.freeWaterMlPerL) ?? NaN,
          cartonMl: num(formula.cartonMl) ?? NaN,
        },
        goalKcal: num(goalKcal)!,
        goalProteinG: num(goalProtein),
        goalFluidMl: num(goalFluid),
        mode,
        cyclicHours: num(cyclicHours) ?? NaN,
        bolusFeedsPerDay: num(feeds) ?? NaN,
        modularPackets: num(packets) ?? 0,
        modularProteinGEach: num(modProtein) ?? 0,
        modularKcalEach: num(modKcal) ?? 0,
        flushSchedule: flush,
        pumpRoundingMlHr: pumpRounding,
        bolusRounding,
        flushRoundingMl: settings.flushRoundingMl,
      })
    : null
  const v = result?.ok ? result.value : null
  const formulaName = FORMULA_PRESETS.find((f) => f.id === formula.presetId)?.name ?? `Custom formula (${formula.kcalPerMl} kcal/mL)`
  const flushLabel = flush === 'q4h' ? 'Q4h' : flush === 'q6h' ? 'Q6h' : 'with each feeding'

  const summary = v
    ? [
        'Tube Feed Regimen',
        `Formula: ${formulaName}`,
        v.mode === 'bolus'
          ? `Bolus: ${fmt(v.volumePerFeedMl ?? 0)} mL × ${v.feedsPerDay} feedings/day${v.cartonsPerDay ? ` (${v.cartonsPerDay} cartons/day)` : ''}`
          : `${v.mode === 'continuous' ? 'Continuous' : 'Cyclic'}: ${fmt(v.rateMlHr ?? 0)} mL/hr × ${fmt(v.infusionHours ?? 0)} h`,
        `Formula volume: ${fmt(v.formulaVolumeMl)} mL/day`,
        v.modularProteinG > 0 ? `Modular protein: ${num(packets)} packet(s)/day (${fmt(v.modularProteinG, 1)} g protein, ${fmt(v.modularKcal)} kcal)` : null,
        `Provides: ${fmt(v.deliveredKcal)} kcal (${v.pctGoalKcal}% of goal), ${fmt(v.deliveredProteinG, 1)} g protein${v.pctGoalProtein != null ? ` (${v.pctGoalProtein}% of goal)` : ''}`,
        `Formula free water: ${fmt(v.formulaFreeWaterMl)} mL`,
        v.flushPerDoseMl > 0 ? `Flush: ${fmt(v.flushPerDoseMl)} mL ${flushLabel} (${v.flushesPerDay}×/day = ${fmt(v.totalFlushMl)} mL)` : 'Flush: for tube patency per protocol',
        `Total water: ${fmt(v.totalWaterMl)} mL/day${v.pctGoalFluid != null ? ` (${v.pctGoalFluid}% of goal)` : ''}`,
      ].filter((l): l is string => l != null)
    : null

  return (
    <ToolShell
      toolId="tube-feed"
      onReset={reset}
      summary={summary}
      inputs={
        <>
          <Card title="Daily goals">
            <div className="space-y-5">
              <NumberField label="Energy goal" value={goalKcal} onChange={setGoalKcal} unit="kcal" step={50} />
              <NumberField label="Protein goal" optional value={goalProtein} onChange={setGoalProtein} unit="g" step={5} />
              <NumberField label="Fluid goal" optional value={goalFluid} onChange={setGoalFluid} unit="mL" step={50} hint="Needed to calculate flushes." />
            </div>
          </Card>
          <Card title="Formula">
            <FormulaPicker value={formula} onChange={setFormula} showCarton={mode === 'bolus'} />
          </Card>
          <Card title="Delivery">
            <div className="space-y-5">
              <Segmented
                label="Delivery mode"
                value={mode}
                onChange={setModeSafe}
                options={[
                  { value: 'continuous', label: '24h Continuous' },
                  { value: 'cyclic', label: 'Cyclic' },
                  { value: 'bolus', label: 'Bolus' },
                ]}
              />
              {mode === 'cyclic' && <NumberField label="Cycle length" value={cyclicHours} onChange={setCyclicHours} unit="hours" step={1} min={1} max={24} />}
              {mode === 'bolus' && <NumberField label="Feedings per day" value={feeds} onChange={setFeeds} unit="feeds" step={1} min={1} max={12} />}
              {mode !== 'bolus' ? (
                <Field label="Pump rate rounding">
                  <Segmented label="Pump rate rounding" value={pumpRounding} onChange={setPumpRounding} options={[{ value: 1, label: '1 mL/hr' }, { value: 5, label: '5 mL/hr' }]} />
                </Field>
              ) : (
                <Field label="Bolus rounding">
                  <Segmented label="Bolus rounding" value={bolusRounding} onChange={setBolusRounding} options={[{ value: 'exact', label: 'Exact (5 mL)' }, { value: 'carton', label: 'Whole cartons' }]} />
                </Field>
              )}
            </div>
          </Card>
          <Card title="Modular protein">
            <div className="space-y-5">
              <NumberField label="Packets per day" value={packets} onChange={setPackets} unit="packets" step={1} max={10} />
              {num(packets) ? (
                <div className="grid gap-5 sm:grid-cols-2">
                  <NumberField label="Protein per packet" value={modProtein} onChange={setModProtein} unit="g" step={1} decimals={1} />
                  <NumberField label="Energy per packet" value={modKcal} onChange={setModKcal} unit="kcal" step={5} />
                </div>
              ) : null}
              <p className="text-sm text-ink-soft">Check your product label for protein and kcal per packet. Modular kcal are subtracted from the formula volume.</p>
            </div>
          </Card>
          <Card title="Water flushes">
            <Segmented
              label="Flush schedule"
              value={flush}
              onChange={setFlush}
              options={[
                { value: 'q4h', label: 'Q4h (6×/day)' },
                { value: 'q6h', label: 'Q6h (4×/day)' },
                ...(mode === 'bolus' ? [{ value: 'perFeed' as const, label: 'With each feeding' }] : []),
              ]}
            />
            <p className="mt-3 text-sm text-ink-soft">Flushes are rounded to the nearest {settings.flushRoundingMl} mL (change in Settings).</p>
          </Card>
        </>
      }
      results={
        <Card title="Regimen">
          {!ready && <Errors items={['Enter an energy goal to see the regimen.']} />}
          {result && !result.ok && <Errors items={result.errors} />}
          {v && result?.ok && (
            <div className="space-y-4">
              {v.mode === 'bolus' ? (
                <Stat
                  emphasis
                  label="Bolus volume"
                  value={fmt(v.volumePerFeedMl ?? 0)}
                  unit={`mL × ${v.feedsPerDay}/day`}
                  sub={v.cartonsPerDay ? `${v.cartonsPerDay} cartons/day (${fmt(v.cartonsPerDay / (v.feedsPerDay ?? 1), 2)} per feeding)` : undefined}
                />
              ) : (
                <Stat emphasis label="Pump rate" value={fmt(v.rateMlHr ?? 0)} unit="mL/hr" sub={`for ${fmt(v.infusionHours ?? 0)} hours`} />
              )}
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Energy" value={fmt(v.deliveredKcal)} unit="kcal" sub={`${v.pctGoalKcal}% of goal`} />
                <Stat label="Protein" value={fmt(v.deliveredProteinG, 1)} unit="g" sub={v.pctGoalProtein != null ? `${v.pctGoalProtein}% of goal` : 'no goal set'} />
                <Stat label="Formula volume" value={fmt(v.formulaVolumeMl)} unit="mL" />
                <Stat label="Formula free water" value={fmt(v.formulaFreeWaterMl)} unit="mL" />
                <Stat
                  label="Flush"
                  value={v.flushPerDoseMl > 0 ? fmt(v.flushPerDoseMl) : '—'}
                  unit={v.flushPerDoseMl > 0 ? 'mL' : undefined}
                  sub={v.flushPerDoseMl > 0 ? `${flushLabel} · ${v.flushesPerDay}×/day` : num(goalFluid) == null ? 'Add fluid goal' : 'Patency only'}
                />
                <Stat label="Total water" value={fmt(v.totalWaterMl)} unit="mL" sub={v.pctGoalFluid != null ? `${v.pctGoalFluid}% of goal` : undefined} />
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
