export type ToolCategory = 'General' | 'Enteral' | 'Critical Care' | 'Dysphagia'

export interface ToolMeta {
  id: string
  name: string
  category: ToolCategory
  description: string
  keywords: string[]
}

export const TOOL_CATEGORIES: ToolCategory[] = ['General', 'Enteral', 'Critical Care', 'Dysphagia']

export const TOOLS: ToolMeta[] = [
  {
    id: 'intake',
    name: 'Intake & Requirements',
    category: 'General',
    description: 'Energy, protein and fluid targets from weight, with BMI, % weight change and ventilation-aware kcal/kg defaults.',
    keywords: ['kcal', 'protein', 'fluid', 'bmi', 'weight loss', 'ubw', 'als', 'vent', 'bipap', 'needs', 'requirements'],
  },
  {
    id: 'tube-feed',
    name: 'Tube Feed Regimen & Flush',
    category: 'Enteral',
    description: 'Pump rate or bolus volume, delivered kcal, protein and water, modular protein, and free-water flushes.',
    keywords: ['enteral', 'formula', 'rate', 'bolus', 'cyclic', 'continuous', 'flush', 'free water', 'modular', 'carton'],
  },
  {
    id: 'titration',
    name: 'Pump Titration Scheduler',
    category: 'Enteral',
    description: 'Step-by-step rate advancement schedule. Solve from start and goal rates, or from the day-1 total you want.',
    keywords: ['advance', 'titrate', 'rate', 'pump', 'schedule', 'goal', 'day 1', 'total', 'start rate'],
  },
  {
    id: 'refeeding',
    name: 'Refeeding Risk & Initiation Guard',
    category: 'Critical Care',
    description: 'Risk screening by ASPEN 2020 or NICE CG32 criteria, conservative starting kcal/kg and monitoring reminders.',
    keywords: ['refeeding', 'phosphorus', 'potassium', 'magnesium', 'thiamin', 'aspen', 'nice', 'malnutrition'],
  },
  {
    id: 'iddsi',
    name: 'IDDSI Thickener Mixing',
    category: 'Dysphagia',
    description: 'Pumps, packets or scoops per serving and per day for IDDSI drink levels 1–4.',
    keywords: ['dysphagia', 'thickener', 'iddsi', 'simplythick', 'thickenup', 'nectar', 'honey', 'pudding', 'slp'],
  },
]
