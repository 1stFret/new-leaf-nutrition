import { useState } from 'react'
import { Card, Errors, Field, NumberField, Select, Stat, Steps, Warnings, num } from '../components/ui'
import { calcThickener, pluralUnit } from '../lib/calculators'
import { IDDSI_LEVEL_NAMES, THICKENER_PRODUCTS, type IddsiLevel } from '../lib/clinicalData'
import { fmt, fromMl } from '../lib/units'
import { ToolShell, VolumeToggle, useVolume } from './shared'

const LEVELS: IddsiLevel[] = [1, 2, 3, 4]

export default function IddsiTool() {
  const [level, setLevel] = useState<IddsiLevel>(2)
  const [productId, setProductId] = useState(THICKENER_PRODUCTS[0]!.id)
  const serving = useVolume()
  const [servings, setServings] = useState('6')

  const reset = () => {
    setLevel(2)
    setProductId(THICKENER_PRODUCTS[0]!.id)
    serving.reset()
    setServings('6')
  }

  const product = THICKENER_PRODUCTS.find((p) => p.id === productId)!
  const ready = serving.ml != null
  const result = ready ? calcThickener({ product, level, servingMl: serving.ml!, servingsPerDay: num(servings) ?? NaN }) : null
  const v = result?.ok ? result.value : null
  const dec = product.increment < 1 ? 1 : 0
  const plural = pluralUnit
  const servingLabel = serving.ml != null ? `${fmt(serving.ml)} mL${serving.unit === 'fl oz' ? ` (${serving.value} fl oz)` : ''}` : ''

  const summary = v
    ? [
        'IDDSI Thickener Mixing',
        `Target: ${IDDSI_LEVEL_NAMES[level]}`,
        `Product: ${product.name}`,
        `Per serving (${servingLabel}): ${fmt(v.unitsPerServing, dec)} ${plural(v.unitsPerServing, v.unitLabel)}`,
        `Per day (${num(servings)} servings): ${fmt(v.unitsPerDay, dec)} ${plural(v.unitsPerDay, v.unitLabel)}`,
        'Ratios are for water/thin liquids; confirm with the IDDSI flow test.',
      ]
    : null

  return (
    <ToolShell
      toolId="iddsi"
      onReset={reset}
      summary={summary}
      inputs={
        <>
          <Card title="Target consistency">
            <Field label="IDDSI drink level">
              <div className="grid grid-cols-2 gap-2">
                {LEVELS.map((l) => {
                  const supported = !!product.ratios[l]
                  const active = l === level
                  return (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLevel(l)}
                      aria-pressed={active}
                      className={`rounded-xl border px-3 py-3 text-left font-bold ${active ? 'border-sage-600 bg-sage-600 text-white' : 'border-wood-200 bg-white text-ink hover:bg-sage-50'} ${
                        supported ? '' : 'opacity-50'
                      }`}
                    >
                      <span className="num block text-xl">Level {l}</span>
                      <span className={`block text-sm font-normal ${active ? 'text-sage-50' : 'text-ink-soft'}`}>{IDDSI_LEVEL_NAMES[l].split('· ')[1]}</span>
                    </button>
                  )
                })}
              </div>
            </Field>
          </Card>
          <Card title="Thickener & servings">
            <div className="space-y-5">
              <Select label="Thickener product" value={productId} onChange={setProductId} options={THICKENER_PRODUCTS.map((p) => ({ value: p.id, label: p.name }))} />
              <p className="-mt-2 text-sm text-ink-soft">
                {product.form}. Verify against the current label. Source: {product.source} (checked {product.checked}).
              </p>
              <NumberField
                label="Serving size"
                value={serving.value}
                onChange={serving.setValue}
                unit={serving.unit}
                step={serving.unit === 'mL' ? 10 : 1}
                decimals={serving.unit === 'mL' ? 0 : 1}
                unitToggle={<VolumeToggle unit={serving.unit} onChange={serving.setUnit} />}
              />
              <NumberField label="Servings per day" value={servings} onChange={setServings} unit="servings" step={1} min={1} max={24} />
            </div>
          </Card>
        </>
      }
      results={
        <Card title="Mixing amounts">
          {!ready && <Errors items={['Enter a serving size to see mixing amounts.']} />}
          {result && !result.ok && <Errors items={result.errors} />}
          {v && result?.ok && (
            <div className="space-y-4">
              <Stat emphasis label="Per serving" value={fmt(v.unitsPerServing, dec)} unit={plural(v.unitsPerServing, v.unitLabel)} sub={`in ${servingLabel} of liquid`} />
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Per day" value={fmt(v.unitsPerDay, dec)} unit={plural(v.unitsPerDay, v.unitLabel)} sub={`${num(servings)} servings`} />
                <Stat
                  label="Exact match volume"
                  value={serving.unit === 'mL' ? fmt(v.matchedServingMl) : fmt(fromMl(v.matchedServingMl, 'fl oz'), 1)}
                  unit={serving.unit}
                  sub={`for ${fmt(v.unitsPerServing, dec)} ${plural(v.unitsPerServing, v.unitLabel)}`}
                />
              </div>
              {v.note && <p className="text-[15px] text-ink">{v.note}</p>}
              <Warnings items={result.warnings} />
              <Steps steps={v.steps} />
            </div>
          )}
        </Card>
      }
    />
  )
}
