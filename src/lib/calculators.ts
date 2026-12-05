// Pure clinical calculation functions. No I/O, no storage, no side effects.
// Every function takes metric inputs (kg, cm, mL) and returns either
// { ok: true, value, warnings } or { ok: false, errors }.
//
// `steps` arrays hold human-readable worked math ("72 kg × 25 kcal/kg = 1,800 kcal")
// so users can see how each number was produced.

import { fmt, isNonNegative, isPositive, round, roundTo } from './units'
import type { IddsiLevel, ThickenerProduct, VentStatus } from './clinicalData'

export type CalcResult<T> =
  | { ok: true; value: T; warnings: string[] }
  | { ok: false; errors: string[] }

function fail<T>(errors: string[]): CalcResult<T> {
  return { ok: false, errors }
}

// ===========================================================================
// 1. Intake & Requirements
// ===========================================================================

export type WeightLossMonths = 1 | 3 | 6 | 12

export type BmiCategory = 'Underweight' | 'Healthy range' | 'Overweight' | 'Obesity'

export interface IntakeInput {
  weightKg: number
  heightCm?: number | null
  ubwKg?: number | null
  weightLossMonths: WeightLossMonths
  ventStatus: VentStatus
  kcalPerKg: number
  proteinGPerKg: number
  fluidMlPerKg: number
}

export interface IntakeResult {
  bmi: number | null
  bmiCategory: BmiCategory | null
  /** Positive = loss, negative = gain. Null when UBW not given. */
  weightChangePct: number | null
  /** True when loss meets the ASPEN/AND chronic-illness malnutrition weight-loss threshold for the timeframe. */
  meetsWeightLossCriterion: boolean
  weightLossThresholdPct: number
  kcal: number
  proteinG: number
  fluidMl: number
  steps: string[]
}

/** ASPEN/AND (2012) weight-loss thresholds for malnutrition in chronic illness. */
export const WEIGHT_LOSS_THRESHOLDS: Record<WeightLossMonths, number> = {
  1: 5,
  3: 7.5,
  6: 10,
  12: 20,
}

export function bmiFrom(weightKg: number, heightCm: number): number {
  const m = heightCm / 100
  return weightKg / (m * m)
}

export function bmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return 'Underweight'
  if (bmi < 25) return 'Healthy range'
  if (bmi < 30) return 'Overweight'
  return 'Obesity'
}

export function percentWeightChange(currentKg: number, usualKg: number): number {
  return ((usualKg - currentKg) / usualKg) * 100
}

export function calcIntake(input: IntakeInput): CalcResult<IntakeResult> {
  const errors: string[] = []
  if (!isPositive(input.weightKg)) errors.push('Enter a current weight above 0.')
  if (!isPositive(input.kcalPerKg)) errors.push('Enter a kcal/kg target above 0.')
  if (!isNonNegative(input.proteinGPerKg)) errors.push('Protein g/kg cannot be negative.')
  if (!isNonNegative(input.fluidMlPerKg)) errors.push('Fluid mL/kg cannot be negative.')
  if (input.heightCm != null && !isPositive(input.heightCm)) errors.push('Height must be above 0.')
  if (input.ubwKg != null && !isPositive(input.ubwKg)) errors.push('Usual body weight must be above 0.')
  if (errors.length) return fail(errors)

  const warnings: string[] = []
  const w = input.weightKg
  const steps: string[] = []

  let bmi: number | null = null
  let cat: BmiCategory | null = null
  if (isPositive(input.heightCm)) {
    bmi = round(bmiFrom(w, input.heightCm), 1)
    cat = bmiCategory(bmi)
    const m = input.heightCm / 100
    steps.push(`BMI = ${fmt(w, 1)} kg ÷ (${fmt(m, 2)} m)² = ${fmt(bmi, 1)} kg/m²`)
    if (input.heightCm < 100 || input.heightCm > 230) warnings.push('Height looks unusual — double-check the unit (cm vs in).')
  }

  let change: number | null = null
  const threshold = WEIGHT_LOSS_THRESHOLDS[input.weightLossMonths]
  let meets = false
  if (isPositive(input.ubwKg)) {
    change = round(percentWeightChange(w, input.ubwKg), 1)
    steps.push(
      `Weight change = (${fmt(input.ubwKg, 1)} − ${fmt(w, 1)}) ÷ ${fmt(input.ubwKg, 1)} × 100 = ${fmt(change, 1)}%`,
    )
    meets = change >= threshold
    if (meets) {
      warnings.push(
        `${fmt(change, 1)}% loss over ${input.weightLossMonths} month${input.weightLossMonths > 1 ? 's' : ''} meets the ≥${threshold}% malnutrition weight-loss criterion (ASPEN/AND, chronic illness).`,
      )
    }
  }

  const kcal = Math.round(w * input.kcalPerKg)
  const proteinG = Math.round(w * input.proteinGPerKg)
  const fluidMl = Math.round(w * input.fluidMlPerKg)
  steps.push(`Energy = ${fmt(w, 1)} kg × ${fmt(input.kcalPerKg, 1)} kcal/kg = ${fmt(kcal)} kcal/day`)
  steps.push(`Protein = ${fmt(w, 1)} kg × ${fmt(input.proteinGPerKg, 2)} g/kg = ${fmt(proteinG)} g/day`)
  steps.push(`Fluid = ${fmt(w, 1)} kg × ${fmt(input.fluidMlPerKg)} mL/kg = ${fmt(fluidMl)} mL/day`)

  if (input.kcalPerKg > 40) warnings.push('kcal/kg above 40 is unusually high — please double-check.')
  if (input.proteinGPerKg > 2.5) warnings.push('Protein above 2.5 g/kg is unusually high — please double-check.')
  if (w < 30 || w > 250) warnings.push('Weight looks unusual — double-check the unit (kg vs lbs).')

  return {
    ok: true,
    warnings,
    value: {
      bmi,
      bmiCategory: cat,
      weightChangePct: change,
      meetsWeightLossCriterion: meets,
      weightLossThresholdPct: threshold,
      kcal,
      proteinG,
      fluidMl,
      steps,
    },
  }
}

// ===========================================================================
// 2. Tube Feed Regimen & Flush
// ===========================================================================

export type DeliveryMode = 'continuous' | 'cyclic' | 'bolus'
export type FlushSchedule = 'q4h' | 'q6h' | 'perFeed'

export interface FormulaValues {
  kcalPerMl: number
  proteinGPerL: number
  freeWaterMlPerL: number
  cartonMl: number
}

export interface TubeFeedInput {
  formula: FormulaValues
  goalKcal: number
  goalProteinG?: number | null
  goalFluidMl?: number | null
  mode: DeliveryMode
  cyclicHours: number
  bolusFeedsPerDay: number
  modularPackets: number
  modularProteinGEach: number
  modularKcalEach: number
  flushSchedule: FlushSchedule
  pumpRoundingMlHr: 1 | 5
  bolusRounding: 'exact' | 'carton'
  flushRoundingMl: number
}

export interface TubeFeedResult {
  mode: DeliveryMode
  infusionHours: number | null
  rateMlHr: number | null
  feedsPerDay: number | null
  volumePerFeedMl: number | null
  cartonsPerDay: number | null
  formulaVolumeMl: number
  formulaKcal: number
  modularKcal: number
  deliveredKcal: number
  formulaProteinG: number
  modularProteinG: number
  deliveredProteinG: number
  formulaFreeWaterMl: number
  flushesPerDay: number
  flushPerDoseMl: number
  totalFlushMl: number
  totalWaterMl: number
  pctGoalKcal: number
  pctGoalProtein: number | null
  pctGoalFluid: number | null
  steps: string[]
}

export function flushesPerDayFor(schedule: FlushSchedule, feedsPerDay: number): number {
  if (schedule === 'q4h') return 6
  if (schedule === 'q6h') return 4
  return feedsPerDay
}

export function calcTubeFeed(input: TubeFeedInput): CalcResult<TubeFeedResult> {
  const errors: string[] = []
  const f = input.formula
  if (!isPositive(f.kcalPerMl)) errors.push('Formula kcal/mL must be above 0.')
  if (!isNonNegative(f.proteinGPerL)) errors.push('Formula protein g/L cannot be negative.')
  if (!isNonNegative(f.freeWaterMlPerL) || f.freeWaterMlPerL > 1000) errors.push('Formula free water must be 0–1,000 mL/L.')
  if (!isPositive(input.goalKcal)) errors.push('Enter a goal kcal/day above 0.')
  if (input.mode === 'cyclic' && (!isPositive(input.cyclicHours) || input.cyclicHours > 24))
    errors.push('Cyclic hours must be between 1 and 24.')
  if (input.mode === 'bolus' && (!Number.isInteger(input.bolusFeedsPerDay) || input.bolusFeedsPerDay < 1))
    errors.push('Bolus feedings per day must be a whole number of 1 or more.')
  if (input.mode === 'bolus' && input.bolusRounding === 'carton' && !isPositive(f.cartonMl))
    errors.push('Carton size must be above 0 to round to cartons.')
  if (!isNonNegative(input.modularPackets) || !Number.isInteger(input.modularPackets))
    errors.push('Modular packets must be a whole number of 0 or more.')
  if (!isNonNegative(input.modularProteinGEach)) errors.push('Modular protein per packet cannot be negative.')
  if (!isNonNegative(input.modularKcalEach)) errors.push('Modular kcal per packet cannot be negative.')
  if (input.goalProteinG != null && !isNonNegative(input.goalProteinG)) errors.push('Goal protein cannot be negative.')
  if (input.goalFluidMl != null && !isNonNegative(input.goalFluidMl)) errors.push('Goal fluid cannot be negative.')
  if (errors.length) return fail(errors)

  const warnings: string[] = []
  const steps: string[] = []

  const modularKcal = input.modularPackets * input.modularKcalEach
  const modularProteinG = input.modularPackets * input.modularProteinGEach
  // Formula provides the energy not covered by modular protein packets.
  const formulaKcalTarget = Math.max(0, input.goalKcal - modularKcal)
  const rawVolume = formulaKcalTarget / f.kcalPerMl
  if (modularKcal > 0) {
    steps.push(`Formula kcal needed = ${fmt(input.goalKcal)} − ${fmt(modularKcal)} (modular) = ${fmt(formulaKcalTarget)} kcal`)
  }
  steps.push(`Formula volume = ${fmt(formulaKcalTarget)} kcal ÷ ${fmt(f.kcalPerMl, 2)} kcal/mL = ${fmt(rawVolume)} mL/day`)

  let infusionHours: number | null = null
  let rate: number | null = null
  let feeds: number | null = null
  let perFeed: number | null = null
  let cartons: number | null = null
  let volume: number

  if (input.mode === 'bolus') {
    feeds = input.bolusFeedsPerDay
    if (input.bolusRounding === 'carton') {
      cartons = Math.max(1, Math.round(rawVolume / f.cartonMl))
      volume = cartons * f.cartonMl
      perFeed = round(volume / feeds, 0)
      steps.push(`Cartons = ${fmt(rawVolume)} mL ÷ ${fmt(f.cartonMl)} mL ≈ ${cartons} carton${cartons > 1 ? 's' : ''}/day = ${fmt(volume)} mL`)
      steps.push(`Per feeding = ${fmt(volume)} mL ÷ ${feeds} feedings ≈ ${fmt(perFeed)} mL (${fmt(cartons / feeds, 2)} cartons)`)
    } else {
      perFeed = Math.max(5, roundTo(rawVolume / feeds, 5))
      volume = perFeed * feeds
      steps.push(`Per feeding = ${fmt(rawVolume)} mL ÷ ${feeds} feedings ≈ ${fmt(perFeed)} mL (rounded to 5 mL)`)
    }
    if (perFeed > 500) warnings.push(`${fmt(perFeed)} mL per bolus is large — consider more feedings per day.`)
  } else {
    infusionHours = input.mode === 'continuous' ? 24 : input.cyclicHours
    const rawRate = rawVolume / infusionHours
    rate = Math.max(input.pumpRoundingMlHr, roundTo(rawRate, input.pumpRoundingMlHr))
    volume = rate * infusionHours
    steps.push(
      `Rate = ${fmt(rawVolume)} mL ÷ ${fmt(infusionHours)} h = ${fmt(rawRate, 1)} mL/hr → ${fmt(rate)} mL/hr (rounded to ${input.pumpRoundingMlHr})`,
    )
    steps.push(`Delivered volume = ${fmt(rate)} mL/hr × ${fmt(infusionHours)} h = ${fmt(volume)} mL`)
    if (rate > 150) warnings.push(`${fmt(rate)} mL/hr is a high pump rate — check tolerance or consider a more concentrated formula.`)
    if (input.mode === 'cyclic' && infusionHours < 8) warnings.push('Cycles under 8 hours require high rates — check tolerance.')
  }

  const formulaKcal = round(volume * f.kcalPerMl, 0)
  const formulaProteinG = round((volume * f.proteinGPerL) / 1000, 1)
  const formulaFreeWaterMl = round((volume * f.freeWaterMlPerL) / 1000, 0)
  const deliveredKcal = formulaKcal + modularKcal
  const deliveredProteinG = round(formulaProteinG + modularProteinG, 1)
  steps.push(`Formula kcal = ${fmt(volume)} mL × ${fmt(f.kcalPerMl, 2)} = ${fmt(formulaKcal)} kcal`)
  steps.push(`Formula protein = ${fmt(volume)} mL × ${fmt(f.proteinGPerL, 1)} g/L ÷ 1,000 = ${fmt(formulaProteinG, 1)} g`)
  if (modularProteinG > 0) steps.push(`Modular protein = ${input.modularPackets} × ${fmt(input.modularProteinGEach, 1)} g = ${fmt(modularProteinG, 1)} g`)
  steps.push(`Formula free water = ${fmt(volume)} mL × ${fmt(f.freeWaterMlPerL)} mL/L ÷ 1,000 = ${fmt(formulaFreeWaterMl)} mL`)

  // Flushes
  const flushes = flushesPerDayFor(input.flushSchedule, feeds ?? 0)
  let flushPerDose = 0
  if (isPositive(input.goalFluidMl) && flushes > 0) {
    const deficit = input.goalFluidMl - formulaFreeWaterMl
    if (deficit > 0) {
      flushPerDose = roundTo(deficit / flushes, input.flushRoundingMl)
      steps.push(`Water still needed = ${fmt(input.goalFluidMl)} − ${fmt(formulaFreeWaterMl)} = ${fmt(deficit)} mL`)
      steps.push(`Flush = ${fmt(deficit)} mL ÷ ${flushes} flushes ≈ ${fmt(flushPerDose)} mL each (rounded to ${input.flushRoundingMl} mL)`)
    } else {
      warnings.push('Formula free water already meets the fluid goal — flush only for tube patency per protocol.')
    }
    if (flushPerDose > 300) warnings.push(`${fmt(flushPerDose)} mL per flush is large — consider more frequent flushes.`)
  } else if (input.flushSchedule === 'perFeed' && flushes === 0) {
    warnings.push('"With each feeding" flushes apply to bolus feeding only.')
  }
  const totalFlush = flushPerDose * flushes
  const totalWater = formulaFreeWaterMl + totalFlush

  const pctKcal = round((deliveredKcal / input.goalKcal) * 100, 0)
  const pctProtein = isPositive(input.goalProteinG) ? round((deliveredProteinG / input.goalProteinG) * 100, 0) : null
  const pctFluid = isPositive(input.goalFluidMl) ? round((totalWater / input.goalFluidMl) * 100, 0) : null
  if (pctKcal < 90 || pctKcal > 110) warnings.push(`Delivered energy is ${pctKcal}% of goal after rounding.`)
  if (pctProtein != null && pctProtein < 90)
    warnings.push(`Protein is ${pctProtein}% of goal — consider modular protein or a higher-protein formula.`)

  return {
    ok: true,
    warnings,
    value: {
      mode: input.mode,
      infusionHours,
      rateMlHr: rate,
      feedsPerDay: feeds,
      volumePerFeedMl: perFeed,
      cartonsPerDay: cartons,
      formulaVolumeMl: volume,
      formulaKcal,
      modularKcal,
      deliveredKcal,
      formulaProteinG,
      modularProteinG,
      deliveredProteinG,
      formulaFreeWaterMl,
      flushesPerDay: flushes,
      flushPerDoseMl: flushPerDose,
      totalFlushMl: totalFlush,
      totalWaterMl: totalWater,
      pctGoalKcal: pctKcal,
      pctGoalProtein: pctProtein,
      pctGoalFluid: pctFluid,
      steps,
    },
  }
}

// ===========================================================================
// 3. Pump Titration Scheduler
// ===========================================================================

export interface TitrationInput {
  startRateMlHr: number
  goalRateMlHr: number
  stepMlHr: number
  stepIntervalHours: number
  /** Hours per day the pump runs (24 = continuous). */
  infusionHours: number
  formula?: Pick<FormulaValues, 'kcalPerMl' | 'proteinGPerL' | 'freeWaterMlPerL'> | null
}

export interface TitrationStep {
  step: number
  startHour: number
  rateMlHr: number
  /** Hours this rate runs within the first infusion day. */
  hoursOnDay1: number
}

export interface TitrationResult {
  schedule: TitrationStep[]
  hoursToGoal: number
  reachesGoalOnDay1: boolean
  day1VolumeMl: number
  day1Kcal: number | null
  day1ProteinG: number | null
  day1FreeWaterMl: number | null
  goalDayVolumeMl: number
  steps: string[]
}

export function calcTitration(input: TitrationInput): CalcResult<TitrationResult> {
  const errors: string[] = []
  if (!isPositive(input.startRateMlHr)) errors.push('Starting rate must be above 0.')
  if (!isPositive(input.goalRateMlHr)) errors.push('Goal rate must be above 0.')
  if (!isPositive(input.infusionHours) || input.infusionHours > 24) errors.push('Infusion hours must be between 1 and 24.')
  if (isPositive(input.startRateMlHr) && isPositive(input.goalRateMlHr) && input.startRateMlHr > input.goalRateMlHr)
    errors.push('Starting rate is above the goal rate.')
  const needsSteps = input.startRateMlHr < input.goalRateMlHr
  if (needsSteps && !isPositive(input.stepMlHr)) errors.push('Step increment must be above 0.')
  if (needsSteps && !isPositive(input.stepIntervalHours)) errors.push('Step interval must be above 0 hours.')
  if (errors.length) return fail(errors)

  const warnings: string[] = []
  const rates: number[] = [input.startRateMlHr]
  while (rates[rates.length - 1]! < input.goalRateMlHr) {
    rates.push(Math.min(input.goalRateMlHr, rates[rates.length - 1]! + input.stepMlHr))
    if (rates.length > 500) break // safety valve
  }
  const interval = needsSteps ? input.stepIntervalHours : 0
  const hoursToGoal = (rates.length - 1) * interval
  const H = input.infusionHours

  const schedule: TitrationStep[] = rates.map((rate, i) => {
    const start = i * interval
    const end = i === rates.length - 1 ? H : (i + 1) * interval
    const hoursOnDay1 = Math.max(0, Math.min(end, H) - Math.min(start, H))
    return { step: i + 1, startHour: start, rateMlHr: rate, hoursOnDay1 }
  })

  const day1Volume = round(schedule.reduce((sum, s) => sum + s.rateMlHr * s.hoursOnDay1, 0), 0)
  const reaches = hoursToGoal < H || (hoursToGoal === 0 && H > 0)
  if (!reaches) warnings.push(`Goal rate is reached after ${fmt(hoursToGoal)} h — beyond the ${fmt(H)} h infusion window on day 1.`)

  const fv = input.formula
  const day1Kcal = fv && isPositive(fv.kcalPerMl) ? round(day1Volume * fv.kcalPerMl, 0) : null
  const day1Protein = fv ? round((day1Volume * fv.proteinGPerL) / 1000, 1) : null
  const day1Water = fv ? round((day1Volume * fv.freeWaterMlPerL) / 1000, 0) : null

  const steps: string[] = []
  if (needsSteps) {
    steps.push(
      `Steps to goal = (${fmt(input.goalRateMlHr)} − ${fmt(input.startRateMlHr)}) ÷ ${fmt(input.stepMlHr)} mL/hr → ${rates.length - 1} increase${rates.length - 1 === 1 ? '' : 's'}`,
    )
    steps.push(`Time to goal = ${rates.length - 1} × ${fmt(interval, 1)} h = ${fmt(hoursToGoal, 1)} h`)
  }
  steps.push(
    `Day-1 volume = ${schedule
      .filter((s) => s.hoursOnDay1 > 0)
      .map((s) => `${fmt(s.rateMlHr)}×${fmt(s.hoursOnDay1, 1)}h`)
      .join(' + ')} = ${fmt(day1Volume)} mL`,
  )

  return {
    ok: true,
    warnings,
    value: {
      schedule,
      hoursToGoal,
      reachesGoalOnDay1: reaches,
      day1VolumeMl: day1Volume,
      day1Kcal,
      day1ProteinG: day1Protein,
      day1FreeWaterMl: day1Water,
      goalDayVolumeMl: round(input.goalRateMlHr * H, 0),
      steps,
    },
  }
}

// ---------------------------------------------------------------------------
// 3b. Titration solved from a Day-1 total
//
// The user knows how much volume they want on day 1 and the step pattern.
// We solve for the starting rate.
//
// Without a cap, every rate is "start + i × step" for interval i, so:
//   Day-1 volume = start × hours + step × Σ(i × hours at step i)
//   → exact start = (total − volume added by the increases) ÷ hours
// With equal intervals this is the same as: start = average − half the climb.
//
// With a cap, rates stop climbing at the cap. Volume still rises steadily as
// the start rises, so we find the exact start by halving the search range.
//
// Pumps need practical numbers, so we round the start to the pump increment
// and pick whichever neighbour lands closest to the target, then report the
// difference honestly.
// ---------------------------------------------------------------------------

export interface TitrationFromTotalInput {
  targetVolumeMl: number
  infusionHours: number
  stepMlHr: number
  stepIntervalHours: number
  /** Optional maximum rate; climbing stops here. */
  capMlHr?: number | null
  roundingMlHr: number
  formula?: Pick<FormulaValues, 'kcalPerMl' | 'proteinGPerL' | 'freeWaterMlPerL'> | null
}

export interface TitrationFromTotalResult {
  targetVolumeMl: number
  averageRateMlHr: number
  exactStartMlHr: number
  startRateMlHr: number
  endRateMlHr: number
  capReached: boolean
  /** Hour at which the final rate begins. */
  hourOfLastIncrease: number
  schedule: TitrationStep[]
  actualVolumeMl: number
  /** actual − target (negative = below target). */
  differenceMl: number
  alternative: { startRateMlHr: number; volumeMl: number } | null
  day1Kcal: number | null
  day1ProteinG: number | null
  day1FreeWaterMl: number | null
  steps: string[]
}

/** Segments of the infusion day: [startHour, hours] for each interval. */
function segments(hours: number, interval: number, step: number): { start: number; hours: number }[] {
  if (step <= 0 || interval <= 0 || interval >= hours) return [{ start: 0, hours }]
  const out: { start: number; hours: number }[] = []
  for (let t = 0; t < hours - 1e-9; t += interval) out.push({ start: t, hours: Math.min(interval, hours - t) })
  return out
}

function ratesFor(start: number, step: number, segs: { start: number; hours: number }[], cap: number | null): number[] {
  return segs.map((_, i) => (cap != null ? Math.min(start + i * step, cap) : start + i * step))
}

function volumeFor(start: number, step: number, segs: { start: number; hours: number }[], cap: number | null): number {
  return ratesFor(start, step, segs, cap).reduce((sum, r, i) => sum + r * segs[i]!.hours, 0)
}

export function calcTitrationFromTotal(input: TitrationFromTotalInput): CalcResult<TitrationFromTotalResult> {
  const errors: string[] = []
  const V = input.targetVolumeMl
  const H = input.infusionHours
  const s = input.stepMlHr
  const t = input.stepIntervalHours
  const cap = input.capMlHr != null && Number.isFinite(input.capMlHr) ? input.capMlHr : null
  const r = input.roundingMlHr
  if (!isPositive(V)) errors.push('Enter a day-1 total above 0.')
  if (!isPositive(H) || H > 24) errors.push('Infusion hours must be between 1 and 24.')
  if (!isNonNegative(s)) errors.push('Step increment cannot be negative.')
  if (isPositive(s) && !isPositive(t)) errors.push('Step interval must be above 0 hours.')
  if (cap != null && !isPositive(cap)) errors.push('Rate cap must be above 0.')
  if (!isPositive(r)) errors.push('Rounding must be above 0.')
  if (errors.length) return fail(errors)

  if (cap != null && V > cap * H + 1e-9) {
    return fail([`Even running at the ${fmt(cap)} mL/hr cap for all ${fmt(H)} hours only gives ${fmt(cap * H)} mL. Lower the total or raise the cap.`])
  }

  const segs = segments(H, t, s)
  const k = segs.length
  const average = V / H
  const addedByIncreases = segs.reduce((sum, seg, i) => sum + s * i * seg.hours, 0)

  // Exact (unrounded) start
  let exact: number
  if (cap == null || Math.abs(volumeFor((V - addedByIncreases) / H, s, segs, cap) - V) < 1e-6) {
    exact = (V - addedByIncreases) / H
  } else {
    // Volume is non-decreasing in start: bisect between 0 and the cap.
    let lo = 0
    let hi = cap
    if (volumeFor(0, s, segs, cap) > V) lo = hi = -1
    else
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2
        if (volumeFor(mid, s, segs, cap) < V) lo = mid
        else hi = mid
      }
    exact = (lo + hi) / 2
  }
  if (exact < 0) {
    return fail([
      `That total would need a start rate below zero. Try a smaller step, a longer step interval, or a larger day-1 total (the step pattern alone adds ${fmt(addedByIncreases)} mL).`,
    ])
  }

  // Round: compare the pump-increment values either side of the exact start.
  const maxStart = cap ?? Infinity
  const down = Math.max(r, Math.floor(exact / r + 1e-9) * r)
  const up = Math.min(maxStart, Math.max(r, Math.ceil(exact / r - 1e-9) * r))
  const vDown = volumeFor(down, s, segs, cap)
  const vUp = volumeFor(up, s, segs, cap)
  const pickUp = Math.abs(vUp - V) < Math.abs(vDown - V)
  const start = pickUp ? up : down
  const alt = up !== down ? { startRateMlHr: pickUp ? down : up, volumeMl: round(pickUp ? vDown : vUp, 0) } : null

  const rates = ratesFor(start, s, segs, cap)
  // Merge consecutive equal rates (after reaching the cap) into one row.
  const schedule: TitrationStep[] = []
  rates.forEach((rate, i) => {
    const last = schedule[schedule.length - 1]
    if (last && last.rateMlHr === rate) last.hoursOnDay1 += segs[i]!.hours
    else schedule.push({ step: schedule.length + 1, startHour: segs[i]!.start, rateMlHr: rate, hoursOnDay1: segs[i]!.hours })
  })
  const actual = round(rates.reduce((sum, rate, i) => sum + rate * segs[i]!.hours, 0), 0)
  const diff = round(actual - V, 0)
  const end = rates[rates.length - 1]!
  const capReached = cap != null && end >= cap

  const warnings: string[] = []
  if (Math.abs(diff) / V > 0.05)
    warnings.push(`After rounding, day 1 is ${fmt(Math.abs(diff))} mL ${diff < 0 ? 'below' : 'above'} the target. A smaller step or 1 mL/hr rounding will land closer.`)
  if (exact < r) warnings.push(`The exact start (${fmt(exact, 1)} mL/hr) is below the smallest pump setting of ${fmt(r)} mL/hr.`)
  if (cap != null && start >= cap) warnings.push('The start rate is already at the cap, so there are no increases.')

  const fv = input.formula
  const steps: string[] = []
  steps.push(`Average rate = ${fmt(V)} mL ÷ ${fmt(H)} h = ${fmt(average, 1)} mL/hr`)
  if (s > 0 && k > 1) {
    const lastSeg = segs[k - 1]!
    steps.push(
      `Steps on day 1 = ${k} (a new rate every ${fmt(t, t % 1 ? 1 : 0)} h${lastSeg.hours !== t ? `; the last one runs ${fmt(lastSeg.hours, 1)} h` : ''})`,
    )
    if (cap == null) {
      if (segs.every((g) => g.hours === t)) {
        const climb = s * (k - 1)
        steps.push(`Total climb = ${fmt(s)} × (${k} − 1) = ${fmt(climb)} mL/hr`)
        steps.push(`Exact start = average − half the climb = ${fmt(average, 1)} − ${fmt(climb / 2, 1)} = ${fmt(exact, 1)} mL/hr`)
      } else {
        steps.push(`Volume added by the increases = ${fmt(addedByIncreases)} mL`)
        steps.push(`Exact start = (${fmt(V)} − ${fmt(addedByIncreases)}) ÷ ${fmt(H)} h = ${fmt(exact, 1)} mL/hr`)
      }
    } else {
      steps.push(`With the ${fmt(cap)} mL/hr cap, the start that gives exactly ${fmt(V)} mL is ${fmt(exact, 1)} mL/hr`)
    }
  } else {
    steps.push(`No increases, so the rate is the average: ${fmt(exact, 1)} mL/hr`)
  }
  if (alt) {
    steps.push(
      `Rounded to ${fmt(r)} mL/hr: start ${fmt(down)} gives ${fmt(round(vDown, 0))} mL, start ${fmt(up)} gives ${fmt(round(vUp, 0))} mL → ${fmt(start)} is closer`,
    )
  } else {
    steps.push(`Start rate = ${fmt(start)} mL/hr (already a ${fmt(r)} mL/hr setting)`)
  }
  steps.push(
    `Day-1 volume = ${schedule.map((g) => `${fmt(g.rateMlHr)}×${fmt(g.hoursOnDay1, g.hoursOnDay1 % 1 ? 1 : 0)}h`).join(' + ')} = ${fmt(actual)} mL (${diff === 0 ? 'exactly on target' : `${fmt(Math.abs(diff))} mL ${diff < 0 ? 'below' : 'above'} target`})`,
  )

  return {
    ok: true,
    warnings,
    value: {
      targetVolumeMl: V,
      averageRateMlHr: round(average, 1),
      exactStartMlHr: round(exact, 1),
      startRateMlHr: start,
      endRateMlHr: end,
      capReached,
      hourOfLastIncrease: schedule[schedule.length - 1]!.startHour,
      schedule,
      actualVolumeMl: actual,
      differenceMl: diff,
      alternative: alt,
      day1Kcal: fv && isPositive(fv.kcalPerMl) ? round(actual * fv.kcalPerMl, 0) : null,
      day1ProteinG: fv ? round((actual * fv.proteinGPerL) / 1000, 1) : null,
      day1FreeWaterMl: fv ? round((actual * fv.freeWaterMlPerL) / 1000, 0) : null,
      steps,
    },
  }
}

// ===========================================================================
// 4. Refeeding Syndrome Risk & Initiation Guard
// ===========================================================================

export type RefeedingStandard = 'ASPEN' | 'NICE'
export type Severity3 = 'none' | 'moderate' | 'significant'
export type ElectrolyteStatus = 'normal' | 'mildlyLow' | 'significantlyLow'

export interface RefeedingInput {
  standard: RefeedingStandard
  weightKg: number
  bmi: number | null
  weightLossPct: number | null
  weightLossMonths: WeightLossMonths
  /** Days of little or no (negligible) intake. */
  daysLittleOrNoIntake: number
  /** ASPEN: reduced (partial) intake severity. */
  reducedIntake: Severity3
  electrolytes: ElectrolyteStatus
  /** NICE: history of alcohol misuse or drugs incl. insulin, chemotherapy, antacids, diuretics. */
  alcoholOrDrugs: boolean
  /** ASPEN */
  fatLoss: Severity3
  /** ASPEN */
  muscleLoss: Severity3
  /** ASPEN: higher-risk comorbidities */
  comorbidity: Severity3
  /** Optional full energy goal to build an advancement plan. */
  goalKcal?: number | null
  /** Chosen day-1 kcal/kg (must sit inside the standard's range). */
  startKcalPerKg?: number | null
}

export type RefeedingRisk = 'Not at risk by these criteria' | 'At risk' | 'Moderate risk' | 'Significant risk' | 'High risk' | 'Extremely high risk'

export interface AdvancementDay {
  label: string
  kcal: number
}

export interface RefeedingResult {
  standard: RefeedingStandard
  risk: RefeedingRisk
  atRisk: boolean
  criteriaMet: string[]
  /** Suggested day-1 kcal/kg range [min, max]. */
  startRangeKcalPerKg: [number, number] | null
  startKcalPerKg: number | null
  startKcal: number | null
  advancement: AdvancementDay[]
  advancementNote: string | null
  monitoring: string[]
  source: string
}

function worst(...vals: Severity3[]): Severity3 {
  if (vals.includes('significant')) return 'significant'
  if (vals.includes('moderate')) return 'moderate'
  return 'none'
}

export function aspenWeightLossSeverity(pct: number | null, months: WeightLossMonths): Severity3 {
  if (pct == null || pct <= 0) return 'none'
  if (months === 1) return pct >= 7.5 ? 'significant' : pct >= 5 ? 'moderate' : 'none'
  if (months === 3) return pct >= 7.5 ? 'significant' : 'none'
  if (months === 6) return pct > 10 ? 'significant' : 'none'
  return 'none' // ASPEN criteria do not cover a 12-month window
}

export function aspenBmiSeverity(bmi: number | null): Severity3 {
  if (bmi == null) return 'none'
  if (bmi < 16) return 'significant'
  if (bmi <= 18.5) return 'moderate'
  return 'none'
}

export function aspenIntakeDaysSeverity(days: number): Severity3 {
  if (days >= 7) return 'significant'
  if (days >= 5) return 'moderate'
  return 'none'
}

const ASPEN_MONITORING = [
  'Check serum potassium, magnesium and phosphorus before starting.',
  'Monitor K, Mg and Phos every 12 hours for the first 3 days in high-risk patients; replete per protocol.',
  'Thiamin 100 mg before feeding (or before dextrose-containing IV fluids), then 100 mg/day for 5–7 days or longer if severe risk.',
  'Count dextrose from IV fluids and medications toward the day-1 limit.',
  'Monitor vital signs, fluid balance and cardiorespiratory status closely during the first days.',
]

const NICE_MONITORING = [
  'Check potassium, phosphate and magnesium before feeding; supplement per NICE CG32 unless levels are already high.',
  'Thiamine 200–300 mg/day plus vitamin B co strong for the first 10 days, starting before feeding (NICE CG32).',
  'Restore circulatory volume and monitor fluid balance and clinical status closely.',
  'Monitor electrolytes daily during the first week, or per local protocol.',
]

export function calcRefeeding(input: RefeedingInput): CalcResult<RefeedingResult> {
  const errors: string[] = []
  if (!isPositive(input.weightKg)) errors.push('Enter a weight above 0.')
  if (!isNonNegative(input.daysLittleOrNoIntake)) errors.push('Days of little or no intake cannot be negative.')
  if (input.bmi != null && !isPositive(input.bmi)) errors.push('BMI must be above 0.')
  if (input.goalKcal != null && !isNonNegative(input.goalKcal)) errors.push('Goal kcal cannot be negative.')
  if (errors.length) return fail(errors)

  const warnings: string[] = []
  const w = input.weightKg
  const criteria: string[] = []
  let risk: RefeedingRisk
  let range: [number, number] | null = null
  let advancementNote: string | null = null

  if (input.standard === 'ASPEN') {
    const items: [string, Severity3][] = [
      [`BMI ${input.bmi ?? '—'}`, aspenBmiSeverity(input.bmi)],
      [`Weight loss ${input.weightLossPct ?? '—'}% over ${input.weightLossMonths} mo`, aspenWeightLossSeverity(input.weightLossPct, input.weightLossMonths)],
      [
        'Energy intake',
        worst(aspenIntakeDaysSeverity(input.daysLittleOrNoIntake), input.reducedIntake),
      ],
      [
        'Pre-feeding K / Phos / Mg',
        input.electrolytes === 'significantlyLow' ? 'significant' : input.electrolytes === 'mildlyLow' ? 'moderate' : 'none',
      ],
      ['Loss of subcutaneous fat', input.fatLoss],
      ['Loss of muscle mass', input.muscleLoss],
      ['Higher-risk comorbidities', input.comorbidity],
    ]
    const sig = items.filter(([, s]) => s === 'significant')
    const mod = items.filter(([, s]) => s === 'moderate')
    for (const [label, s] of items) if (s !== 'none') criteria.push(`${label}: ${s}`)
    if (sig.length >= 1) risk = 'Significant risk'
    else if (mod.length >= 2) risk = 'Moderate risk'
    else risk = 'Not at risk by these criteria'
    if (risk !== 'Not at risk by these criteria') {
      range = [10, 20]
      advancementNote = 'Advance by about 33% of goal every 1–2 days as tolerated (ASPEN 2020).'
    }
    if (input.weightLossMonths === 12 && (input.weightLossPct ?? 0) > 0)
      warnings.push('ASPEN weight-loss criteria cover 1, 3 and 6 months; the 12-month value was not scored.')
    if (risk === 'Not at risk by these criteria' && mod.length === 1)
      warnings.push('One moderate criterion was found; ASPEN moderate risk needs two.')
  } else {
    const bmi = input.bmi
    const wl = input.weightLossMonths <= 6 ? input.weightLossPct ?? 0 : 0
    const d = input.daysLittleOrNoIntake
    const major: string[] = []
    const minor: string[] = []
    if (bmi != null && bmi < 16) major.push(`BMI < 16 (${bmi})`)
    else if (bmi != null && bmi < 18.5) minor.push(`BMI < 18.5 (${bmi})`)
    if (wl > 15) major.push(`Weight loss > 15% in 3–6 months (${wl}%)`)
    else if (wl > 10) minor.push(`Weight loss > 10% in 3–6 months (${wl}%)`)
    if (d > 10) major.push(`Little or no intake > 10 days (${d})`)
    else if (d > 5) minor.push(`Little or no intake > 5 days (${d})`)
    if (input.electrolytes !== 'normal') major.push('Low K, Phos or Mg before feeding')
    if (input.alcoholOrDrugs) minor.push('Alcohol misuse or relevant drugs (insulin, chemotherapy, antacids, diuretics)')
    criteria.push(...major.map((m) => `Major: ${m}`), ...minor.map((m) => `Minor: ${m}`))

    const extreme = (bmi != null && bmi < 14) || d > 15
    const high = major.length >= 1 || minor.length >= 2
    if (extreme) {
      risk = 'Extremely high risk'
      range = [0, 5]
      criteria.push(bmi != null && bmi < 14 ? `Extreme: BMI < 14 (${bmi})` : `Extreme: negligible intake > 15 days (${d})`)
      advancementNote = 'Start at a maximum of 5 kcal/kg/day; increase slowly to meet or exceed full needs by day 4–7 (NICE CG32).'
    } else if (high) {
      risk = 'High risk'
      range = [0, 10]
      advancementNote = 'Start at a maximum of 10 kcal/kg/day; increase slowly to meet or exceed full needs by day 4–7 (NICE CG32).'
    } else if (d > 5) {
      risk = 'At risk'
      advancementNote = 'Little or no intake for more than 5 days: give no more than 50% of requirements for the first 2 days (NICE CG32).'
    } else {
      risk = 'Not at risk by these criteria'
    }
    if (input.weightLossMonths === 12 && (input.weightLossPct ?? 0) > 0)
      warnings.push('NICE weight-loss criteria cover 3–6 months; the 12-month value was not scored.')
  }

  const atRisk = risk !== 'Not at risk by these criteria'
  let startKcalPerKg: number | null = null
  let startKcal: number | null = null
  if (range) {
    const chosen = input.startKcalPerKg
    if (chosen != null && isPositive(chosen)) {
      startKcalPerKg = Math.min(Math.max(chosen, range[0]), range[1])
      if (startKcalPerKg !== chosen) warnings.push(`Day-1 kcal/kg was limited to the ${input.standard} range (${range[0]}–${range[1]}).`)
    } else {
      // Conservative default: lowest non-zero end of the range.
      startKcalPerKg = range[0] > 0 ? range[0] : range[1]
    }
    startKcal = Math.round(w * startKcalPerKg)
  } else if (risk === 'At risk' && isPositive(input.goalKcal)) {
    startKcal = Math.round(input.goalKcal * 0.5)
  }

  // Advancement plan
  const advancement: AdvancementDay[] = []
  const goal = input.goalKcal
  if (isPositive(goal) && startKcal != null) {
    if (startKcal >= goal) {
      warnings.push('Day-1 kcal already meets the goal — check the goal value.')
      advancement.push({ label: 'Day 1', kcal: Math.round(goal) })
    } else if (input.standard === 'ASPEN') {
      const inc = goal * 0.33
      let kcal = startKcal
      let i = 1
      advancement.push({ label: 'Start', kcal: Math.round(kcal) })
      while (kcal < goal && i < 10) {
        kcal = Math.min(goal, kcal + inc)
        advancement.push({ label: `Step ${i} (after 1–2 days)`, kcal: Math.round(kcal) })
        i++
      }
    } else if (risk === 'At risk') {
      advancement.push({ label: 'Days 1–2 (≤50%)', kcal: startKcal }, { label: 'Day 3 onward', kcal: Math.round(goal) })
    } else {
      // NICE: reach full needs by day 4–7 → linear plan reaching goal on day 5 (middle of the window).
      const days = 5
      for (let day = 1; day <= days; day++) {
        const kcal = startKcal + ((goal - startKcal) * (day - 1)) / (days - 1)
        advancement.push({ label: `Day ${day}`, kcal: Math.round(kcal) })
      }
    }
  }

  return {
    ok: true,
    warnings,
    value: {
      standard: input.standard,
      risk,
      atRisk,
      criteriaMet: criteria,
      startRangeKcalPerKg: range,
      startKcalPerKg,
      startKcal,
      advancement,
      advancementNote,
      monitoring: atRisk ? (input.standard === 'ASPEN' ? ASPEN_MONITORING : NICE_MONITORING) : [],
      source:
        input.standard === 'ASPEN'
          ? 'da Silva JSV et al. ASPEN Consensus Recommendations for Refeeding Syndrome. Nutr Clin Pract. 2020;35(2):178-195.'
          : 'NICE CG32: Nutrition support for adults (2006, updated 2017).',
    },
  }
}

// ===========================================================================
// 5. IDDSI & Thickener Mixing
// ===========================================================================

/** "pump" → "pumps", "6 g packet (Level 2)" → "6 g packets (Level 2)" when n ≠ 1. */
export function pluralUnit(n: number, label: string): string {
  return n === 1 ? label : label.replace(/\b(pump|scoop|packet)\b/, '$1s')
}

export interface ThickenerInput {
  product: ThickenerProduct
  level: IddsiLevel
  servingMl: number
  servingsPerDay: number
}

export interface ThickenerResult {
  unitLabel: string
  exactUnitsPerServing: number
  unitsPerServing: number
  /** Liquid volume that exactly matches the rounded amount of thickener. */
  matchedServingMl: number
  unitsPerDay: number
  note: string | null
  steps: string[]
}

export function calcThickener(input: ThickenerInput): CalcResult<ThickenerResult> {
  const errors: string[] = []
  const ratio = input.product.ratios[input.level]
  if (!ratio) errors.push(`${input.product.name} has no label directions for IDDSI Level ${input.level}.`)
  if (!isPositive(input.servingMl)) errors.push('Serving size must be above 0.')
  if (!Number.isInteger(input.servingsPerDay) || input.servingsPerDay < 1) errors.push('Servings per day must be a whole number of 1 or more.')
  if (errors.length || !ratio) return fail(errors)

  const warnings: string[] = []
  const exact = (input.servingMl / ratio.perMl) * ratio.units
  const inc = input.product.increment
  const rounded = Math.max(inc, roundTo(exact, inc))
  const matched = round((rounded / ratio.units) * ratio.perMl, 0)
  const daily = round(rounded * input.servingsPerDay, 2)
  const steps = [
    `Label: ${fmt(ratio.units, 1)} ${ratio.unitLabel} per ${fmt(ratio.perMl)} mL`,
    `Per serving = ${fmt(input.servingMl)} mL ÷ ${fmt(ratio.perMl)} mL × ${fmt(ratio.units, 1)} = ${fmt(exact, 2)} → ${fmt(rounded, inc < 1 ? 1 : 0)}`,
    `Per day = ${fmt(rounded, inc < 1 ? 1 : 0)} × ${input.servingsPerDay} servings = ${fmt(daily, inc < 1 ? 1 : 0)}`,
  ]
  if (Math.abs(rounded - exact) / exact > 0.1) {
    warnings.push(
      `Rounding changes the amount by more than 10%. For an exact match, use ${fmt(rounded, inc < 1 ? 1 : 0)} ${pluralUnit(rounded, ratio.unitLabel)} in ${fmt(matched)} mL of liquid.`,
    )
  }
  warnings.push('Ratios are for water/thin liquids. Confirm thickness with the IDDSI flow test before serving.')

  return {
    ok: true,
    warnings,
    value: {
      unitLabel: ratio.unitLabel,
      exactUnitsPerServing: round(exact, 2),
      unitsPerServing: rounded,
      matchedServingMl: matched,
      unitsPerDay: daily,
      note: ratio.note ?? null,
      steps,
    },
  }
}
