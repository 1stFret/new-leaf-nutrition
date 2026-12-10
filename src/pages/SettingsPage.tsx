import { Card, Field, NumberField, Segmented } from '../components/ui'
import { DEFAULT_VENT_KCAL_PER_KG, VENT_GUIDANCE, VENT_LABELS, type VentStatus } from '../lib/clinicalData'
import { useSettings } from '../state/settings'
import { useAuth } from '../state/auth'
import { TokenNotice } from '../components/TokenNotice'
import { LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { validateFirstName } from '../lib/names'
import { Link } from 'react-router-dom'

export default function SettingsPage() {
  const { settings, update, resetSettings } = useSettings()
  const { email, role, displayName, signOut, saveDisplayName } = useAuth()
  const [nameDraft, setNameDraft] = useState(displayName ?? '')
  const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setNameDraft(displayName ?? ''), [displayName])
  const saveName = async () => {
    const check = validateFirstName(nameDraft)
    if (!check.ok) return setNameMsg({ ok: false, text: check.message })
    const res = await saveDisplayName(check.value)
    setNameMsg(res.ok ? { ok: true, text: 'Saved.' } : { ok: false, text: res.message })
  }
  const setVent = (k: VentStatus, v: string) => {
    const n = parseFloat(v)
    update({ ventKcalPerKg: { ...settings.ventKcalPerKg, [k]: Number.isFinite(n) ? n : DEFAULT_VENT_KCAL_PER_KG[k] } })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold">Settings</h1>
        <p className="mt-1 text-ink-soft">
          These are your preferences, saved on this device only. They contain no patient information. Each calculator can still override them for a single
          calculation.
        </p>
      </div>

      <Card title="Account">
        <div className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-[auto_1fr]">
            <dt className="font-bold text-ink">Signed in as</dt>
            <dd className="text-ink-soft">{displayName ? `${displayName} (${email})` : email}</dd>
            <dt className="font-bold text-ink">Role</dt>
            <dd className="text-ink-soft">{role === 'admin' ? 'Admin' : role === 'dietitian' ? 'Dietitian' : 'Not set yet'}</dd>
          </dl>
          <div>
            <label htmlFor="settings-first-name" className="mb-1.5 block text-[15px] font-bold text-ink">
              First name
            </label>
            <div className="flex gap-2">
              <input
                id="settings-first-name"
                type="text"
                autoComplete="given-name"
                maxLength={40}
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value)
                  setNameMsg(null)
                }}
                className="h-12 min-w-0 flex-1 rounded-xl border border-wood-200 bg-white px-3.5 text-lg text-ink focus:border-sage-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void saveName()}
                disabled={nameDraft.trim() === (displayName ?? '')}
                className="h-12 rounded-xl bg-sage-600 px-5 text-[15px] font-bold text-white hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save
              </button>
            </div>
            {nameMsg && (
              <p role="status" className={`mt-1.5 text-sm ${nameMsg.ok ? 'text-sage-700' : 'text-rose-ink'}`}>
                {nameMsg.text}
              </p>
            )}
          </div>
          <TokenNotice />
          {role === 'admin' && (
            <Link to="/requests" className="inline-flex h-12 items-center rounded-xl border border-sage-200 bg-sage-50 px-5 text-[15px] font-bold text-sage-800 hover:bg-sage-100">
              Review access requests
            </Link>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex h-12 items-center gap-2 rounded-xl border border-wood-200 bg-white px-5 text-[15px] font-bold text-wood-700 hover:bg-wood-100"
          >
            <LogOut size={20} aria-hidden="true" /> Sign out
          </button>
        </div>
      </Card>

      <Card title="Clinical standards">
        <Field label="Default refeeding criteria" hint="ASPEN 2020 consensus or NICE CG32. You can switch inside the refeeding tool at any time.">
          <Segmented label="Default refeeding criteria" value={settings.refeedingStandard} onChange={(v) => update({ refeedingStandard: v })} options={[{ value: 'ASPEN', label: 'ASPEN 2020' }, { value: 'NICE', label: 'NICE CG32' }]} />
        </Field>
      </Card>

      <Card title="Rounding">
        <div className="space-y-5">
          <Field label="Pump rate">
            <Segmented label="Pump rate rounding" value={settings.pumpRoundingMlHr} onChange={(v) => update({ pumpRoundingMlHr: v })} options={[{ value: 1, label: 'Nearest 1 mL/hr' }, { value: 5, label: 'Nearest 5 mL/hr' }]} />
          </Field>
          <Field label="Bolus volume">
            <Segmented label="Bolus rounding" value={settings.bolusRounding} onChange={(v) => update({ bolusRounding: v })} options={[{ value: 'exact', label: 'Exact (nearest 5 mL)' }, { value: 'carton', label: 'Whole cartons' }]} />
          </Field>
          <Field label="Water flushes">
            <Segmented label="Flush rounding" value={settings.flushRoundingMl} onChange={(v) => update({ flushRoundingMl: v })} options={[{ value: 5, label: 'Nearest 5 mL' }, { value: 10, label: 'Nearest 10 mL' }]} />
          </Field>
        </div>
      </Card>

      <Card title="Default units">
        <div className="space-y-5">
          <Field label="Weight">
            <Segmented label="Weight unit" value={settings.weightUnit} onChange={(v) => update({ weightUnit: v })} options={[{ value: 'kg', label: 'kg' }, { value: 'lbs', label: 'lbs' }]} />
          </Field>
          <Field label="Height">
            <Segmented label="Height unit" value={settings.heightUnit} onChange={(v) => update({ heightUnit: v })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
          </Field>
          <Field label="Drink serving size">
            <Segmented label="Volume unit" value={settings.volumeUnit} onChange={(v) => update({ volumeUnit: v })} options={[{ value: 'mL', label: 'mL' }, { value: 'fl oz', label: 'fl oz' }]} />
          </Field>
        </div>
      </Card>

      <Card title="Energy defaults by respiratory status">
        <p className="mb-5 text-[15px] text-ink-soft">
          The Intake calculator pre-fills these kcal/kg values when you choose a respiratory status. They are starting points to verify — indirect calorimetry is
          preferred where available.
        </p>
        <div className="space-y-6">
          {(Object.keys(VENT_LABELS) as VentStatus[]).map((k) => (
            <NumberField
              key={k}
              label={VENT_LABELS[k]}
              value={String(settings.ventKcalPerKg[k])}
              onChange={(v) => setVent(k, v)}
              unit="kcal/kg"
              step={1}
              decimals={1}
              hint={VENT_GUIDANCE[k]}
            />
          ))}
        </div>
      </Card>

      <div className="flex justify-end">
        <button type="button" onClick={resetSettings} className="h-12 rounded-xl border-2 border-wood-400 bg-paper px-5 font-bold text-wood-700 hover:bg-wood-100">
          Restore default settings
        </button>
      </div>
    </div>
  )
}
