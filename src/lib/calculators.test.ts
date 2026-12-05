import { describe, expect, it } from 'vitest'
import {
  aspenBmiSeverity,
  aspenIntakeDaysSeverity,
  aspenWeightLossSeverity,
  bmiCategory,
  calcIntake,
  calcRefeeding,
  calcThickener,
  calcTitration,
  calcTitrationFromTotal,
  calcTubeFeed,
  type IntakeInput,
  type RefeedingInput,
  type TubeFeedInput,
} from './calculators'
import { FORMULA_PRESETS, THICKENER_PRODUCTS } from './clinicalData'
import { fmt, fromKg, round, roundTo, toCm, toKg, toMl } from './units'

function ok<T>(r: { ok: true; value: T } | { ok: false; errors: string[] }): T {
  if (!r.ok) throw new Error('Expected ok result, got: ' + r.errors.join('; '))
  return r.value
}

const osmolite12 = FORMULA_PRESETS.find((f) => f.id === 'osmolite-1-2')!
const twocal = FORMULA_PRESETS.find((f) => f.id === 'twocal-hn')!

// ---------------------------------------------------------------------------
describe('units', () => {
  it('converts lbs ↔ kg', () => {
    expect(round(toKg(154, 'lbs'), 2)).toBe(69.85)
    expect(round(fromKg(70, 'lbs'), 1)).toBe(154.3)
    expect(toKg(70, 'kg')).toBe(70)
  })
  it('converts in → cm and fl oz → mL', () => {
    expect(toCm(70, 'in')).toBeCloseTo(177.8, 5)
    expect(round(toMl(4, 'fl oz'), 1)).toBe(118.3)
  })
  it('rounds to increments', () => {
    expect(roundTo(62.5, 5)).toBe(65)
    expect(roundTo(62.4, 5)).toBe(60)
    expect(roundTo(71.5, 1)).toBe(72)
    expect(roundTo(1.25, 0.5)).toBe(1.5)
  })
  it('formats with separators', () => {
    expect(fmt(1800)).toBe('1,800')
    expect(fmt(62.456, 1)).toBe('62.5')
  })
})

// ---------------------------------------------------------------------------
describe('calcIntake', () => {
  const base: IntakeInput = {
    weightKg: 72,
    heightCm: 175,
    ubwKg: 80,
    weightLossMonths: 3,
    ventStatus: 'spontaneous',
    kcalPerKg: 25,
    proteinGPerKg: 1.2,
    fluidMlPerKg: 30,
  }

  it('computes kcal, protein and fluid from weight', () => {
    const v = ok(calcIntake(base))
    expect(v.kcal).toBe(1800)
    expect(v.proteinG).toBe(86) // 86.4 → 86
    expect(v.fluidMl).toBe(2160)
  })

  it('computes BMI and category', () => {
    const v = ok(calcIntake(base))
    expect(v.bmi).toBe(23.5)
    expect(v.bmiCategory).toBe('Healthy range')
    expect(bmiCategory(18.4)).toBe('Underweight')
    expect(bmiCategory(30)).toBe('Obesity')
  })

  it('computes % weight loss and flags the timeframe threshold', () => {
    const v = ok(calcIntake(base))
    expect(v.weightChangePct).toBe(10) // (80-72)/80
    expect(v.meetsWeightLossCriterion).toBe(true) // ≥7.5% in 3 months
    const six = ok(calcIntake({ ...base, weightLossMonths: 6, ubwKg: 78 }))
    expect(six.weightChangePct).toBe(7.7)
    expect(six.meetsWeightLossCriterion).toBe(false) // needs ≥10% in 6 months
  })

  it('reports weight gain as a negative change with no flag', () => {
    const v = ok(calcIntake({ ...base, ubwKg: 70 }))
    expect(v.weightChangePct).toBe(-2.9)
    expect(v.meetsWeightLossCriterion).toBe(false)
  })

  it('works without height or UBW', () => {
    const v = ok(calcIntake({ ...base, heightCm: null, ubwKg: null }))
    expect(v.bmi).toBeNull()
    expect(v.weightChangePct).toBeNull()
  })

  it('rejects zero or negative weight', () => {
    const r = calcIntake({ ...base, weightKg: 0 })
    expect(r.ok).toBe(false)
  })

  it('warns on implausible values', () => {
    const r = calcIntake({ ...base, weightKg: 300, kcalPerKg: 45 })
    expect(r.ok && r.warnings.length).toBeGreaterThanOrEqual(2)
  })

  it('shows worked steps', () => {
    const v = ok(calcIntake(base))
    expect(v.steps).toContain('Energy = 72.0 kg × 25.0 kcal/kg = 1,800 kcal/day')
  })
})

// ---------------------------------------------------------------------------
describe('calcTubeFeed', () => {
  const base: TubeFeedInput = {
    formula: osmolite12,
    goalKcal: 1800,
    goalProteinG: 86,
    goalFluidMl: 2160,
    mode: 'continuous',
    cyclicHours: 12,
    bolusFeedsPerDay: 5,
    modularPackets: 0,
    modularProteinGEach: 15,
    modularKcalEach: 60,
    flushSchedule: 'q4h',
    pumpRoundingMlHr: 1,
    bolusRounding: 'exact',
    flushRoundingMl: 5,
  }

  it('continuous: 1,800 kcal of a 1.2 formula = 1,500 mL → 63 mL/hr', () => {
    const v = ok(calcTubeFeed(base))
    expect(v.rateMlHr).toBe(63) // 62.5 → 63
    expect(v.formulaVolumeMl).toBe(1512)
    expect(v.deliveredKcal).toBe(1814)
    expect(v.deliveredProteinG).toBe(83.9)
    expect(v.formulaFreeWaterMl).toBe(1240)
  })

  it('continuous with 5 mL/hr pump rounding', () => {
    const v = ok(calcTubeFeed({ ...base, pumpRoundingMlHr: 5 }))
    expect(v.rateMlHr).toBe(65)
    expect(v.formulaVolumeMl).toBe(1560)
  })

  it('flush: water deficit split across Q4h flushes, rounded to 5 mL', () => {
    const v = ok(calcTubeFeed(base))
    // 2160 - 1240 = 920 mL ÷ 6 = 153.3 → 155
    expect(v.flushesPerDay).toBe(6)
    expect(v.flushPerDoseMl).toBe(155)
    expect(v.totalFlushMl).toBe(930)
    expect(v.totalWaterMl).toBe(2170)
  })

  it('flush Q6h', () => {
    const v = ok(calcTubeFeed({ ...base, flushSchedule: 'q6h' }))
    expect(v.flushesPerDay).toBe(4)
    expect(v.flushPerDoseMl).toBe(230) // 920/4
  })

  it('no flush needed when formula water meets goal', () => {
    const r = calcTubeFeed({ ...base, goalFluidMl: 1000 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.flushPerDoseMl).toBe(0)
      expect(r.warnings.some((w) => w.includes('tube patency'))).toBe(true)
    }
  })

  it('cyclic over 12 h doubles the rate', () => {
    const v = ok(calcTubeFeed({ ...base, mode: 'cyclic', cyclicHours: 12 }))
    expect(v.rateMlHr).toBe(125)
    expect(v.formulaVolumeMl).toBe(1500)
  })

  it('bolus exact: per-feed volume rounded to 5 mL', () => {
    const v = ok(calcTubeFeed({ ...base, mode: 'bolus', bolusFeedsPerDay: 5 }))
    expect(v.volumePerFeedMl).toBe(300)
    expect(v.formulaVolumeMl).toBe(1500)
    expect(v.rateMlHr).toBeNull()
  })

  it('bolus rounded to whole cartons', () => {
    const v = ok(calcTubeFeed({ ...base, mode: 'bolus', bolusFeedsPerDay: 4, bolusRounding: 'carton' }))
    // 1500 / 237 = 6.33 → 6 cartons = 1422 mL
    expect(v.cartonsPerDay).toBe(6)
    expect(v.formulaVolumeMl).toBe(1422)
    expect(v.volumePerFeedMl).toBe(356) // 355.5 → 356
  })

  it('flush with each bolus feeding', () => {
    const v = ok(calcTubeFeed({ ...base, mode: 'bolus', bolusFeedsPerDay: 5, flushSchedule: 'perFeed' }))
    expect(v.flushesPerDay).toBe(5)
  })

  it('modular protein reduces formula kcal and adds protein', () => {
    const v = ok(calcTubeFeed({ ...base, modularPackets: 2 }))
    // formula kcal target = 1800 - 120 = 1680 → 1400 mL → 58.3 → 58 mL/hr
    expect(v.rateMlHr).toBe(58)
    expect(v.modularProteinG).toBe(30)
    expect(v.deliveredProteinG).toBe(round((58 * 24 * 55.5) / 1000 + 30, 1))
  })

  it('warns on low protein', () => {
    const r = calcTubeFeed({ ...base, goalProteinG: 120 })
    expect(r.ok && r.warnings.some((w) => w.startsWith('Protein is'))).toBe(true)
  })

  it('rejects invalid inputs', () => {
    expect(calcTubeFeed({ ...base, goalKcal: 0 }).ok).toBe(false)
    expect(calcTubeFeed({ ...base, mode: 'cyclic', cyclicHours: 30 }).ok).toBe(false)
    expect(calcTubeFeed({ ...base, mode: 'bolus', bolusFeedsPerDay: 2.5 }).ok).toBe(false)
  })

  it('2.0 kcal/mL formula warns on high rate only when needed', () => {
    const r = calcTubeFeed({ ...base, formula: twocal, goalKcal: 3000, mode: 'cyclic', cyclicHours: 8 })
    expect(r.ok && r.value.rateMlHr).toBe(188) // 1500 mL / 8 h = 187.5
    expect(r.ok && r.warnings.some((w) => w.includes('high pump rate'))).toBe(true)
  })
})

// ---------------------------------------------------------------------------
describe('calcTitration', () => {
  it('builds a step schedule and day-1 totals', () => {
    const v = ok(
      calcTitration({ startRateMlHr: 20, goalRateMlHr: 60, stepMlHr: 10, stepIntervalHours: 4, infusionHours: 24, formula: osmolite12 }),
    )
    expect(v.schedule.map((s) => s.rateMlHr)).toEqual([20, 30, 40, 50, 60])
    expect(v.hoursToGoal).toBe(16)
    // 20×4 + 30×4 + 40×4 + 50×4 + 60×8 = 80+120+160+200+480 = 1040
    expect(v.day1VolumeMl).toBe(1040)
    expect(v.day1Kcal).toBe(1248)
    expect(v.day1ProteinG).toBe(57.7)
    expect(v.reachesGoalOnDay1).toBe(true)
    expect(v.goalDayVolumeMl).toBe(1440)
  })

  it('caps the last step at goal when the increment overshoots', () => {
    const v = ok(calcTitration({ startRateMlHr: 25, goalRateMlHr: 65, stepMlHr: 15, stepIntervalHours: 6, infusionHours: 24 }))
    expect(v.schedule.map((s) => s.rateMlHr)).toEqual([25, 40, 55, 65])
    expect(v.day1Kcal).toBeNull()
  })

  it('flags when goal is not reached within the infusion window', () => {
    const r = calcTitration({ startRateMlHr: 10, goalRateMlHr: 100, stepMlHr: 10, stepIntervalHours: 4, infusionHours: 12 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.reachesGoalOnDay1).toBe(false)
      expect(r.value.hoursToGoal).toBe(36)
      // only first 12 h count: 10×4 + 20×4 + 30×4 = 240
      expect(r.value.day1VolumeMl).toBe(240)
    }
  })

  it('start equal to goal needs no steps', () => {
    const v = ok(calcTitration({ startRateMlHr: 60, goalRateMlHr: 60, stepMlHr: 0, stepIntervalHours: 0, infusionHours: 20 }))
    expect(v.schedule).toHaveLength(1)
    expect(v.day1VolumeMl).toBe(1200)
  })

  it('rejects start above goal and missing increments', () => {
    expect(calcTitration({ startRateMlHr: 80, goalRateMlHr: 60, stepMlHr: 10, stepIntervalHours: 4, infusionHours: 24 }).ok).toBe(false)
    expect(calcTitration({ startRateMlHr: 20, goalRateMlHr: 60, stepMlHr: 0, stepIntervalHours: 4, infusionHours: 24 }).ok).toBe(false)
  })
})

// ---------------------------------------------------------------------------
describe('calcRefeeding', () => {
  const base: RefeedingInput = {
    standard: 'ASPEN',
    weightKg: 50,
    bmi: 20,
    weightLossPct: 0,
    weightLossMonths: 3,
    daysLittleOrNoIntake: 0,
    reducedIntake: 'none',
    electrolytes: 'normal',
    alcoholOrDrugs: false,
    fatLoss: 'none',
    muscleLoss: 'none',
    comorbidity: 'none',
    goalKcal: 1500,
  }

  describe('ASPEN 2020', () => {
    it('severity helpers follow the consensus thresholds', () => {
      expect(aspenBmiSeverity(15.9)).toBe('significant')
      expect(aspenBmiSeverity(17)).toBe('moderate')
      expect(aspenBmiSeverity(18.6)).toBe('none')
      expect(aspenWeightLossSeverity(5, 1)).toBe('moderate')
      expect(aspenWeightLossSeverity(8, 3)).toBe('significant')
      expect(aspenWeightLossSeverity(10, 6)).toBe('none')
      expect(aspenWeightLossSeverity(10.5, 6)).toBe('significant')
      expect(aspenIntakeDaysSeverity(5)).toBe('moderate')
      expect(aspenIntakeDaysSeverity(7)).toBe('significant')
    })

    it('no criteria → not at risk, no start range', () => {
      const v = ok(calcRefeeding(base))
      expect(v.atRisk).toBe(false)
      expect(v.startRangeKcalPerKg).toBeNull()
      expect(v.monitoring).toHaveLength(0)
    })

    it('one moderate criterion is not enough', () => {
      const v = ok(calcRefeeding({ ...base, bmi: 17 }))
      expect(v.risk).toBe('Not at risk by these criteria')
    })

    it('two moderate criteria → moderate risk', () => {
      const v = ok(calcRefeeding({ ...base, bmi: 17, daysLittleOrNoIntake: 5 }))
      expect(v.risk).toBe('Moderate risk')
      expect(v.startRangeKcalPerKg).toEqual([10, 20])
    })

    it('one significant criterion → significant risk, conservative 10 kcal/kg default', () => {
      const v = ok(calcRefeeding({ ...base, bmi: 15 }))
      expect(v.risk).toBe('Significant risk')
      expect(v.startKcalPerKg).toBe(10)
      expect(v.startKcal).toBe(500)
    })

    it('advances by 33% of goal per step until goal', () => {
      const v = ok(calcRefeeding({ ...base, bmi: 15 }))
      // 500 → 995 → 1490 → 1500
      expect(v.advancement.map((d) => d.kcal)).toEqual([500, 995, 1490, 1500])
    })

    it('clamps a chosen start kcal/kg to the 10–20 range', () => {
      const r = calcRefeeding({ ...base, bmi: 15, startKcalPerKg: 25 })
      expect(r.ok && r.value.startKcalPerKg).toBe(20)
      expect(r.ok && r.warnings.some((w) => w.includes('limited'))).toBe(true)
    })
  })

  describe('NICE CG32', () => {
    const nice = { ...base, standard: 'NICE' as const }

    it('one major criterion → high risk, max 10 kcal/kg', () => {
      const v = ok(calcRefeeding({ ...nice, electrolytes: 'mildlyLow' }))
      expect(v.risk).toBe('High risk')
      expect(v.startRangeKcalPerKg).toEqual([0, 10])
      expect(v.startKcal).toBe(500)
    })

    it('two minor criteria → high risk', () => {
      const v = ok(calcRefeeding({ ...nice, bmi: 18, alcoholOrDrugs: true }))
      expect(v.risk).toBe('High risk')
    })

    it('one minor criterion alone → not high risk', () => {
      const v = ok(calcRefeeding({ ...nice, bmi: 18 }))
      expect(v.risk).toBe('Not at risk by these criteria')
    })

    it('BMI < 14 → extremely high risk, max 5 kcal/kg', () => {
      const v = ok(calcRefeeding({ ...nice, bmi: 13.5 }))
      expect(v.risk).toBe('Extremely high risk')
      expect(v.startKcalPerKg).toBe(5)
      expect(v.startKcal).toBe(250)
    })

    it('negligible intake > 15 days → extremely high risk', () => {
      const v = ok(calcRefeeding({ ...nice, daysLittleOrNoIntake: 16 }))
      expect(v.risk).toBe('Extremely high risk')
    })

    it('> 5 days little intake alone → at risk, 50% for 2 days', () => {
      const v = ok(calcRefeeding({ ...nice, daysLittleOrNoIntake: 6 }))
      expect(v.risk).toBe('At risk')
      expect(v.startKcal).toBe(750)
      expect(v.advancement.map((d) => d.kcal)).toEqual([750, 1500])
    })

    it('high-risk plan reaches goal by day 5', () => {
      const v = ok(calcRefeeding({ ...nice, bmi: 15 }))
      expect(v.advancement).toHaveLength(5)
      expect(v.advancement[0]!.kcal).toBe(500)
      expect(v.advancement[4]!.kcal).toBe(1500)
    })

    it('ignores a 12-month weight-loss window with a warning', () => {
      const r = calcRefeeding({ ...nice, weightLossPct: 20, weightLossMonths: 12 })
      expect(r.ok && r.value.risk).toBe('Not at risk by these criteria')
      expect(r.ok && r.warnings.length).toBeGreaterThan(0)
    })
  })

  it('rejects invalid weight', () => {
    expect(calcRefeeding({ ...base, weightKg: -1 }).ok).toBe(false)
  })
})

// ---------------------------------------------------------------------------
describe('calcThickener', () => {
  const pump = THICKENER_PRODUCTS.find((p) => p.id === 'simplythick-pump')!
  const packets = THICKENER_PRODUCTS.find((p) => p.id === 'simplythick-packets')!
  const tuc = THICKENER_PRODUCTS.find((p) => p.id === 'thickenup-clear-na')!

  it('SimplyThick pump: 240 mL at Level 3 = 4 pumps, 6 servings = 24/day', () => {
    const v = ok(calcThickener({ product: pump, level: 3, servingMl: 240, servingsPerDay: 6 }))
    expect(v.unitsPerServing).toBe(4)
    expect(v.unitsPerDay).toBe(24)
  })

  it('Level 1 pump: 1 pump per 180 mL', () => {
    const v = ok(calcThickener({ product: pump, level: 1, servingMl: 180, servingsPerDay: 1 }))
    expect(v.unitsPerServing).toBe(1)
  })

  it('packets round to whole units and suggest a matched volume', () => {
    const r = calcThickener({ product: packets, level: 2, servingMl: 200, servingsPerDay: 3 })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.exactUnitsPerServing).toBe(1.67)
      expect(r.value.unitsPerServing).toBe(2)
      expect(r.value.matchedServingMl).toBe(240)
      expect(r.warnings.some((w) => w.includes('2 6 g packets (Level 2) in 240 mL'))).toBe(true)
    }
  })

  it('Level 4 packets use two Level 3 packets per 4 fl oz', () => {
    const v = ok(calcThickener({ product: packets, level: 4, servingMl: 120, servingsPerDay: 1 }))
    expect(v.unitsPerServing).toBe(2)
    expect(v.unitLabel).toContain('12 g')
  })

  it('ThickenUp Clear rounds to half scoops', () => {
    const v = ok(calcThickener({ product: tuc, level: 3, servingMl: 200, servingsPerDay: 5 }))
    // 200/125 × 2 = 3.2 → 3.0
    expect(v.unitsPerServing).toBe(3)
    expect(v.unitsPerDay).toBe(15)
  })

  it('errors when a product has no directions for a level', () => {
    const r = calcThickener({ product: tuc, level: 1, servingMl: 200, servingsPerDay: 1 })
    expect(r.ok).toBe(false)
  })

  it('never returns zero units for a tiny serving', () => {
    const v = ok(calcThickener({ product: pump, level: 2, servingMl: 30, servingsPerDay: 1 }))
    expect(v.unitsPerServing).toBe(1)
  })
})

// ---------------------------------------------------------------------------
describe('calcTitrationFromTotal', () => {
  const base = { targetVolumeMl: 1040, infusionHours: 24, stepMlHr: 10, stepIntervalHours: 4, capMlHr: null, roundingMlHr: 1 }

  it('no cap: start = average − half the climb (worked example)', () => {
    const v = ok(calcTitrationFromTotal(base))
    expect(v.averageRateMlHr).toBe(43.3)
    expect(v.exactStartMlHr).toBe(18.3)
    expect(v.startRateMlHr).toBe(18)
    expect(v.schedule.map((s) => s.rateMlHr)).toEqual([18, 28, 38, 48, 58, 68])
    expect(v.endRateMlHr).toBe(68)
    expect(v.actualVolumeMl).toBe(1032)
    expect(v.differenceMl).toBe(-8)
    expect(v.alternative).toEqual({ startRateMlHr: 19, volumeMl: 1056 })
  })

  it('5 mL/hr rounding picks the closer of 15 and 20', () => {
    const v = ok(calcTitrationFromTotal({ ...base, roundingMlHr: 5 }))
    // start 15 → 960 mL (−80); start 20 → 1080 mL (+40)
    expect(v.startRateMlHr).toBe(20)
    expect(v.actualVolumeMl).toBe(1080)
    expect(v.endRateMlHr).toBe(70)
    expect(v.alternative).toEqual({ startRateMlHr: 15, volumeMl: 960 })
  })

  it('with a 60 mL/hr cap it recovers the original 20 → 60 schedule exactly', () => {
    const v = ok(calcTitrationFromTotal({ ...base, capMlHr: 60, roundingMlHr: 5 }))
    expect(v.exactStartMlHr).toBe(20)
    expect(v.startRateMlHr).toBe(20)
    expect(v.schedule.map((s) => s.rateMlHr)).toEqual([20, 30, 40, 50, 60])
    expect(v.schedule[4]!.hoursOnDay1).toBe(8) // holds at cap for the last 8 h
    expect(v.actualVolumeMl).toBe(1040)
    expect(v.differenceMl).toBe(0)
    expect(v.capReached).toBe(true)
    expect(v.hourOfLastIncrease).toBe(16)
  })

  it('matches the forward calculator (round trip)', () => {
    const fwd = ok(calcTitration({ startRateMlHr: 25, goalRateMlHr: 65, stepMlHr: 10, stepIntervalHours: 3, infusionHours: 20 }))
    const back = ok(calcTitrationFromTotal({ targetVolumeMl: fwd.day1VolumeMl, infusionHours: 20, stepMlHr: 10, stepIntervalHours: 3, capMlHr: 65, roundingMlHr: 5 }))
    expect(back.startRateMlHr).toBe(25)
    expect(back.actualVolumeMl).toBe(fwd.day1VolumeMl)
  })

  it('uneven last interval is weighted by its shorter time', () => {
    const v = ok(calcTitrationFromTotal({ ...base, targetVolumeMl: 900, infusionHours: 20, stepIntervalHours: 6 }))
    expect(v.exactStartMlHr).toBe(33)
    expect(v.schedule.map((s) => [s.rateMlHr, s.hoursOnDay1])).toEqual([[33, 6], [43, 6], [53, 6], [63, 2]])
    expect(v.actualVolumeMl).toBe(900)
  })

  it('no step means a flat rate at the average', () => {
    const v = ok(calcTitrationFromTotal({ ...base, targetVolumeMl: 1200, stepMlHr: 0 }))
    expect(v.startRateMlHr).toBe(50)
    expect(v.schedule).toHaveLength(1)
  })

  it('rejects a total above cap × hours', () => {
    const r = calcTitrationFromTotal({ ...base, targetVolumeMl: 1500, capMlHr: 60 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toContain('1,440 mL')
  })

  it('rejects a total too small for the step pattern', () => {
    const r = calcTitrationFromTotal({ ...base, targetVolumeMl: 300 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toContain('below zero')
  })

  it('adds day-1 nutrition when a formula is given', () => {
    const v = ok(calcTitrationFromTotal({ ...base, capMlHr: 60, formula: osmolite12 }))
    expect(v.day1Kcal).toBe(1248)
    expect(v.day1ProteinG).toBe(57.7)
  })
})
