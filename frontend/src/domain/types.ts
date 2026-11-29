// Shared domain types for GYMnetics. Pure data shapes — no React, no I/O.

export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra'
export type FitnessGoal =
  | 'muscle_gain'
  | 'fat_loss'
  | 'recomposition'
  | 'maintenance'
  | 'strength'
  | 'general_fitness'
export type Experience = 'beginner' | 'intermediate' | 'advanced'

export interface BodyProfile {
  name: string
  age: number
  sex: Sex
  heightCm: number
  weightKg: number
  targetWeightKg: number
  activityLevel: ActivityLevel
  trainingDaysPerWeek: number
  experience: Experience
  goal: FitnessGoal
  bodyFatPct?: number | null
  updatedAt?: string
}

/** Where a record's values came from. Never blur these together in the UI. */
export type DataOrigin = 'illustrative' | 'database' | 'user' | 'estimate' | 'demo'

/** External database a record came from, when origin is 'database'. */
export type FoodProvider = 'usda_fdc' | 'open_food_facts' | 'fnri'

export interface SourceInfo {
  origin: DataOrigin
  label: string
  provider?: FoodProvider
  /** Record id in the provider, e.g. "fdc:171705" or "off:4800016644108". */
  ref?: string
  /** ISO time the record was fetched from the provider. */
  retrievedAt?: string
  /** ISO date the record was last verified against its source, or null when never verified. */
  verifiedAt: string | null
}
