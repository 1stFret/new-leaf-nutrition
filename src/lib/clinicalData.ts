// Reference data used by the calculators.
//
// EVERY value here must be verified by a registered dietitian against the current
// product label / primary source before clinical use. Products are reformulated;
// update the value and the `checked` date when you verify.

export type FormulaCategory = 'Standard' | 'Fiber' | 'Calorie-dense' | 'Peptide' | 'Renal' | 'Diabetes' | 'Plant-based'

export interface FormulaPreset {
  id: string
  name: string
  maker: string
  category: FormulaCategory
  kcalPerMl: number
  proteinGPerL: number
  freeWaterMlPerL: number
  /** Typical single-container size used for "round to cartons" bolus math. */
  cartonMl: number
  source: string
  checked: string
}

export const FORMULA_PRESETS: FormulaPreset[] = [
  {
    id: 'osmolite-1',
    name: 'Osmolite 1 Cal',
    maker: 'Abbott',
    category: 'Standard',
    kcalPerMl: 1.06,
    proteinGPerL: 44.3,
    freeWaterMlPerL: 842,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'osmolite-1-2',
    name: 'Osmolite 1.2 Cal',
    maker: 'Abbott',
    category: 'Standard',
    kcalPerMl: 1.2,
    proteinGPerL: 55.5,
    freeWaterMlPerL: 820,
    cartonMl: 237,
    source: 'WVU Medicine SICU nutrition formulary',
    checked: '2026-12',
  },
  {
    id: 'jevity-1-5',
    name: 'Jevity 1.5 Cal',
    maker: 'Abbott',
    category: 'Fiber',
    kcalPerMl: 1.5,
    proteinGPerL: 63.8,
    freeWaterMlPerL: 760,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'twocal-hn',
    name: 'TwoCal HN',
    maker: 'Abbott',
    category: 'Calorie-dense',
    kcalPerMl: 2.0,
    proteinGPerL: 83.5,
    freeWaterMlPerL: 700,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'vital-af-1-2',
    name: 'Vital AF 1.2 Cal',
    maker: 'Abbott',
    category: 'Peptide',
    kcalPerMl: 1.2,
    proteinGPerL: 75,
    freeWaterMlPerL: 811,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'glucerna-1-2',
    name: 'Glucerna 1.2 Cal',
    maker: 'Abbott',
    category: 'Diabetes',
    kcalPerMl: 1.2,
    proteinGPerL: 60,
    freeWaterMlPerL: 805,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'nepro',
    name: 'Nepro with Carb Steady',
    maker: 'Abbott',
    category: 'Renal',
    kcalPerMl: 1.8,
    proteinGPerL: 81,
    freeWaterMlPerL: 727,
    cartonMl: 237,
    source: 'Hendricks Regional Health enteral formulary card (May 2022)',
    checked: '2026-12',
  },
  {
    id: 'kate-peptide-1-5',
    name: 'Kate Farms Peptide 1.5',
    maker: 'Kate Farms',
    category: 'Plant-based',
    kcalPerMl: 1.54,
    proteinGPerL: 73.8,
    freeWaterMlPerL: 700,
    cartonMl: 325,
    source: 'Kate Farms Peptide 1.5 product data sheet (1,538 kcal/L; 24 g protein per 325 mL; 70% free water)',
    checked: '2026-12',
  },
]

// ---------------------------------------------------------------------------
// Thickeners (IDDSI drink levels 1–4). Ratios are for water / thin liquids only.
// Milk, juice, supplements and carbonated drinks can need different amounts.
// ---------------------------------------------------------------------------

export type IddsiLevel = 1 | 2 | 3 | 4

export const IDDSI_LEVEL_NAMES: Record<IddsiLevel, string> = {
  1: 'Level 1 · Slightly thick',
  2: 'Level 2 · Mildly thick',
  3: 'Level 3 · Moderately thick',
  4: 'Level 4 · Extremely thick',
}

export interface ThickenerRatio {
  /** Units of product... */
  units: number
  /** ...per this many mL of liquid. */
  perMl: number
  /** What one unit is, e.g. "pump", "6 g packet". */
  unitLabel: string
  note?: string
}

export interface ThickenerProduct {
  id: string
  name: string
  form: string
  /** Smallest practical amount: 1 = whole units only, 0.5 = half units OK. */
  increment: number
  ratios: Partial<Record<IddsiLevel, ThickenerRatio>>
  source: string
  checked: string
}

export const THICKENER_PRODUCTS: ThickenerProduct[] = [
  {
    id: 'simplythick-pump',
    name: 'SimplyThick EasyMix (pump bottle)',
    form: 'Xanthan gum gel',
    increment: 1,
    ratios: {
      1: { units: 1, perMl: 180, unitLabel: 'pump', note: '1 pump per 6 fl oz' },
      2: { units: 1, perMl: 120, unitLabel: 'pump' },
      3: { units: 2, perMl: 120, unitLabel: 'pump' },
      4: { units: 4, perMl: 120, unitLabel: 'pump' },
    },
    source: 'SimplyThick EasyMix bottle & pump directions; VA Nutrition & Food Services mixing sheet (06/2023)',
    checked: '2026-12',
  },
  {
    id: 'simplythick-packets',
    name: 'SimplyThick EasyMix (single packets)',
    form: 'Xanthan gum gel',
    increment: 1,
    ratios: {
      1: { units: 1, perMl: 120, unitLabel: '4 g packet (Level 1)' },
      2: { units: 1, perMl: 120, unitLabel: '6 g packet (Level 2)' },
      3: { units: 1, perMl: 120, unitLabel: '12 g packet (Level 3)' },
      4: { units: 2, perMl: 120, unitLabel: '12 g packet (Level 3)', note: 'Two Level 3 packets per 4 fl oz' },
    },
    source: 'SimplyThick EasyMix packet directions; VA Nutrition & Food Services mixing sheet (06/2023)',
    checked: '2026-12',
  },
  {
    id: 'thickenup-clear-na',
    name: 'Resource ThickenUp Clear (North America, 1.4 g scoop)',
    form: 'Xanthan gum powder',
    increment: 0.5,
    ratios: {
      2: { units: 1, perMl: 125, unitLabel: 'scoop' },
      3: { units: 2, perMl: 125, unitLabel: 'scoop' },
      4: { units: 3, perMl: 125, unitLabel: 'scoop', note: 'Label range 3–3.5 scoops per 125 mL; verify with IDDSI spoon tilt test' },
    },
    source: 'Nestlé Resource ThickenUp Clear mixing chart (1.4 g scoop; Southern Health staff copy)',
    checked: '2026-12',
  },
]

// ---------------------------------------------------------------------------
// Default kcal/kg suggestions by ventilation status (editable in Settings).
// These are starting points only. Indirect calorimetry is preferred.
// ---------------------------------------------------------------------------

export type VentStatus = 'spontaneous' | 'niv' | 'trachVent'

export const VENT_LABELS: Record<VentStatus, string> = {
  spontaneous: 'Spontaneous',
  niv: 'BiPAP / NIV',
  trachVent: 'Trach / Vent',
}

export const DEFAULT_VENT_KCAL_PER_KG: Record<VentStatus, number> = {
  spontaneous: 30,
  niv: 28,
  trachVent: 22,
}

export const VENT_GUIDANCE: Record<VentStatus, string> = {
  spontaneous:
    'General adult range 25–35 kcal/kg (NICE CG32). In ALS, intake ≥30 kcal/kg IBW has been associated with longer survival (PMC10663338).',
  niv: 'NIV lowered resting energy expenditure by about 7% in ALS patients (Georges et al., BMC Pulm Med 2014). Start slightly below spontaneous needs and monitor weight.',
  trachVent:
    'Measured REE in ventilator-dependent ALS patients was about one-third below predictive equations (Siirala et al., Nutr Metab 2010). Start conservatively, monitor weight closely; indirect calorimetry strongly preferred.',
}

export const DEFAULT_PROTEIN_G_PER_KG = 1.2
export const DEFAULT_FLUID_ML_PER_KG = 30

// ---------------------------------------------------------------------------
// CDR recertification requirements (per five-year cycle)
// ---------------------------------------------------------------------------
export type CdrCredential = 'RD' | 'DTR'

export const CDR_REQUIREMENTS: Record<CdrCredential, { label: string; totalHours: number; ethicsHours: number }> = {
  RD: { label: 'RD / RDN', totalHours: 75, ethicsHours: 1 },
  DTR: { label: 'DTR / NDTR', totalHours: 50, ethicsHours: 1 },
}

export const CDR_REQUIREMENTS_SOURCE = {
  // 1 CPEU = 1 hour. The 1 CPEU may be in ethics OR health equity.
  // Cycle dates are shown on the Dashboard of each practitioner's myCDR account.
  source: 'CDR, Universal PDP Guide and Recertification Information (cdrnet.org/recertification-information, cdrnet.org/universalpdpguide)',
  checked: '2026-12',
} as const
