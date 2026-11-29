import type { ActivityLevel, BodyProfile, FitnessGoal, Sex } from './types'

/**
 * Body analysis engine.
 * BMR: Mifflin-St Jeor (1990). TDEE: BMR × activity factor.
 * Goal adjustments and macro rules are transparent, documented defaults — see ASSUMPTIONS.
 */

export const ACTIVITY_FACTORS: Record<ActivityLevel, { factor: number; label: string; description: string }> = {
  sedentary: { factor: 1.2, label: 'Sedentary', description: 'Desk job, little or no exercise' },
  light: { factor: 1.375, label: 'Lightly active', description: 'Light exercise 1–3 days/week' },
  moderate: { factor: 1.55, label: 'Moderately active', description: 'Moderate exercise 3–5 days/week' },
  very: { factor: 1.725, label: 'Very active', description: 'Hard exercise 6–7 days/week' },
  extra: { factor: 1.9, label: 'Extremely active', description: 'Physical job plus hard training' },
}

export interface GoalRule {
  label: string
  /** Fractional change applied to TDEE (e.g. -0.2 = 20% deficit). */
  calorieAdjustment: number
  /** Protein in grams per kg of body weight. */
  proteinPerKg: number
  /** Share of calories from fat. */
  fatShare: number
}

export const GOAL_RULES: Record<FitnessGoal, GoalRule> = {
  muscle_gain: { label: 'Muscle gain', calorieAdjustment: 0.1, proteinPerKg: 2.0, fatShare: 0.25 },
  fat_loss: { label: 'Fat loss', calorieAdjustment: -0.2, proteinPerKg: 2.2, fatShare: 0.25 },
  recomposition: { label: 'Body recomposition', calorieAdjustment: -0.05, proteinPerKg: 2.2, fatShare: 0.25 },
  maintenance: { label: 'Maintenance', calorieAdjustment: 0, proteinPerKg: 1.6, fatShare: 0.3 },
  strength: { label: 'Strength development', calorieAdjustment: 0.05, proteinPerKg: 1.8, fatShare: 0.3 },
  general_fitness: { label: 'General fitness', calorieAdjustment: 0, proteinPerKg: 1.4, fatShare: 0.3 },
}

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const
/** Fiber: 14 g per 1000 kcal (Institute of Medicine adequate intake basis). */
export const FIBER_G_PER_1000_KCAL = 14
/** Minimum fat floor in g/kg to keep hormone-relevant intake reasonable. */
export const MIN_FAT_G_PER_KG = 0.6

export const ASSUMPTIONS = [
  'BMR uses the Mifflin-St Jeor equation: 10×kg + 6.25×cm − 5×age, +5 (male) or −161 (female).',
  'TDEE = BMR × activity factor (1.2 sedentary to 1.9 extremely active).',
  'Goal adjusts TDEE: fat loss −20%, recomposition −5%, muscle gain +10%, strength +5%, maintenance and general fitness 0%.',
  'Protein is set per kg of current body weight (1.4–2.2 g/kg depending on goal).',
  'Fat is 25–30% of calories, never below 0.6 g/kg. Carbohydrates fill the remaining calories.',
  'Fiber target is 14 g per 1000 kcal.',
  'These are population estimates. Real needs vary; recalibrate using your weight trend after 2–3 weeks.',
]

export class ValidationError extends Error {}

export function validateProfile(p: BodyProfile): string[] {
  const errors: string[] = []
  if (!Number.isFinite(p.age) || p.age < 15 || p.age > 100) errors.push('Age must be between 15 and 100.')
  if (!Number.isFinite(p.heightCm) || p.heightCm < 120 || p.heightCm > 230) errors.push('Height must be between 120 and 230 cm.')
  if (!Number.isFinite(p.weightKg) || p.weightKg < 30 || p.weightKg > 300) errors.push('Weight must be between 30 and 300 kg.')
  if (!Number.isFinite(p.targetWeightKg) || p.targetWeightKg < 30 || p.targetWeightKg > 300)
    errors.push('Target weight must be between 30 and 300 kg.')
  if (!Number.isInteger(p.trainingDaysPerWeek) || p.trainingDaysPerWeek < 0 || p.trainingDaysPerWeek > 7)
    errors.push('Training days must be a whole number from 0 to 7.')
  if (p.bodyFatPct != null && (p.bodyFatPct < 3 || p.bodyFatPct > 60)) errors.push('Body-fat % must be between 3 and 60.')
  return errors
}

export function mifflinStJeor(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'male' ? base + 5 : base - 161
}

export function tdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_FACTORS[activity].factor
}

export interface BodyTargets {
  bmr: number
  tdee: number
  calorieTarget: number
  /** Positive = surplus, negative = deficit (kcal/day). */
  calorieDelta: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number
  warnings: string[]
}

const round = (n: number) => Math.round(n)

export function calculateTargets(p: BodyProfile): BodyTargets {
  const errors = validateProfile(p)
  if (errors.length) throw new ValidationError(errors.join(' '))

  const rule = GOAL_RULES[p.goal]
  const bmr = mifflinStJeor(p.weightKg, p.heightCm, p.age, p.sex)
  const t = tdee(bmr, p.activityLevel)
  const calorieTarget = t * (1 + rule.calorieAdjustment)

  const proteinG = rule.proteinPerKg * p.weightKg
  const fatG = Math.max((calorieTarget * rule.fatShare) / KCAL_PER_G.fat, MIN_FAT_G_PER_KG * p.weightKg)
  const carbKcal = calorieTarget - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat
  const carbsG = Math.max(carbKcal / KCAL_PER_G.carbs, 0)
  const fiberG = (calorieTarget / 1000) * FIBER_G_PER_1000_KCAL

  const warnings: string[] = []
  if (calorieTarget < bmr) warnings.push('Calorie target is below your estimated BMR. Consider a smaller deficit.')
  const floor = p.sex === 'male' ? 1500 : 1200
  if (calorieTarget < floor)
    warnings.push(`Calorie target is under ${floor} kcal. Very low intakes should be supervised by a professional.`)
  if (carbKcal < 0) warnings.push('Protein and fat targets exceed the calorie target; carbohydrates set to 0 g.')

  return {
    bmr: round(bmr),
    tdee: round(t),
    calorieTarget: round(calorieTarget),
    calorieDelta: round(calorieTarget - t),
    proteinG: round(proteinG),
    carbsG: round(carbsG),
    fatG: round(fatG),
    fiberG: round(fiberG),
    warnings,
  }
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100
  return weightKg / (m * m)
}
