// Unit conversions and rounding helpers. All math is done in metric internally
// (kg, cm, mL); imperial units are display/input conveniences only.

export type WeightUnit = 'kg' | 'lbs'
export type HeightUnit = 'cm' | 'in'
export type VolumeUnit = 'mL' | 'fl oz'

export const LBS_PER_KG = 2.20462262185
export const CM_PER_IN = 2.54
export const ML_PER_FL_OZ = 29.5735295625

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value / LBS_PER_KG
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg * LBS_PER_KG
}

export function toCm(value: number, unit: HeightUnit): number {
  return unit === 'cm' ? value : value * CM_PER_IN
}

export function fromCm(cm: number, unit: HeightUnit): number {
  return unit === 'cm' ? cm : cm / CM_PER_IN
}

export function toMl(value: number, unit: VolumeUnit): number {
  return unit === 'mL' ? value : value * ML_PER_FL_OZ
}

export function fromMl(ml: number, unit: VolumeUnit): number {
  return unit === 'mL' ? ml : ml / ML_PER_FL_OZ
}

/** Round to a fixed number of decimal places (half away from zero). */
export function round(value: number, decimals = 0): number {
  const f = 10 ** decimals
  return Math.sign(value) * Math.round(Math.abs(value) * f + Number.EPSILON) / f
}

/** Round to the nearest multiple of `increment` (e.g. 5 mL). */
export function roundTo(value: number, increment: number): number {
  if (increment <= 0) return value
  return round(Math.round(value / increment + Number.EPSILON * 10) * increment, 6)
}

/** True when `n` is a finite number greater than zero. */
export function isPositive(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0
}

/** True when `n` is a finite number zero or greater. */
export function isNonNegative(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0
}

/** Format a number with thousands separators and fixed decimals, e.g. 1,800 or 62.5 */
export function fmt(value: number, decimals = 0): string {
  return round(value, decimals).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}
