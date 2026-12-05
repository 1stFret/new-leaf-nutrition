// User PREFERENCES only (units, rounding, default standards, pinned tools).
// These contain no patient information, so they may be saved in the browser.
// Calculator inputs are NEVER stored here or anywhere else — they live only in
// component state and vanish on reset, navigation or reload.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_VENT_KCAL_PER_KG, type VentStatus } from '../lib/clinicalData'
import type { RefeedingStandard } from '../lib/calculators'
import type { HeightUnit, VolumeUnit, WeightUnit } from '../lib/units'

export interface Settings {
  refeedingStandard: RefeedingStandard
  pumpRoundingMlHr: 1 | 5
  bolusRounding: 'exact' | 'carton'
  flushRoundingMl: 5 | 10
  weightUnit: WeightUnit
  heightUnit: HeightUnit
  volumeUnit: VolumeUnit
  ventKcalPerKg: Record<VentStatus, number>
  pinnedTools: string[]
}

export const DEFAULT_SETTINGS: Settings = {
  refeedingStandard: 'ASPEN',
  pumpRoundingMlHr: 1,
  bolusRounding: 'exact',
  flushRoundingMl: 5,
  weightUnit: 'kg',
  heightUnit: 'cm',
  volumeUnit: 'mL',
  ventKcalPerKg: { ...DEFAULT_VENT_KCAL_PER_KG },
  pinnedTools: ['intake', 'tube-feed'],
}

const STORAGE_KEY = 'newleaf.preferences.v1'

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      ventKcalPerKg: { ...DEFAULT_SETTINGS.ventKcalPerKg, ...(parsed.ventKcalPerKg ?? {}) },
      pinnedTools: Array.isArray(parsed.pinnedTools) ? parsed.pinnedTools.filter((t) => typeof t === 'string') : DEFAULT_SETTINGS.pinnedTools,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

interface SettingsContextValue {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  togglePin: (toolId: string) => void
  resetSettings: () => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      /* storage unavailable (private mode) — preferences just won't persist */
    }
  }, [settings])

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])
  const togglePin = useCallback(
    (id: string) =>
      setSettings((s) => ({
        ...s,
        pinnedTools: s.pinnedTools.includes(id) ? s.pinnedTools.filter((t) => t !== id) : [...s.pinnedTools, id],
      })),
    [],
  )
  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), [])

  const value = useMemo(() => ({ settings, update, togglePin, resetSettings }), [settings, update, togglePin, resetSettings])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider')
  return ctx
}
