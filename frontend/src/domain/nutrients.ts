import type { Sex, SourceInfo } from './types'

/**
 * Nutrient engine. Foods store nutrients per 100 g.
 * `null` means "unknown / not in the record" and is NEVER treated as zero.
 */

export const MACRO_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'satFat', 'unsatFat', 'fiber', 'sugar'] as const
export const MICRO_KEYS = [
  'vitA', 'vitB1', 'vitB2', 'vitB3', 'vitB6', 'vitB12', 'vitC', 'vitD', 'vitE', 'vitK',
  'calcium', 'iron', 'magnesium', 'potassium', 'zinc', 'sodium', 'phosphorus', 'selenium', 'folate', 'choline',
] as const

export type MacroKey = (typeof MACRO_KEYS)[number]
export type MicroKey = (typeof MICRO_KEYS)[number]
export type NutrientKey = MacroKey | MicroKey

export type NutrientValues = Partial<Record<NutrientKey, number | null>>

export const NUTRIENT_META: Record<NutrientKey, { label: string; unit: string }> = {
  kcal: { label: 'Calories', unit: 'kcal' },
  protein: { label: 'Protein', unit: 'g' },
  carbs: { label: 'Carbohydrates', unit: 'g' },
  fat: { label: 'Total fat', unit: 'g' },
  satFat: { label: 'Saturated fat', unit: 'g' },
  unsatFat: { label: 'Unsaturated fat', unit: 'g' },
  fiber: { label: 'Fiber', unit: 'g' },
  sugar: { label: 'Sugar', unit: 'g' },
  vitA: { label: 'Vitamin A', unit: 'µg RAE' },
  vitB1: { label: 'Vitamin B1 (thiamin)', unit: 'mg' },
  vitB2: { label: 'Vitamin B2 (riboflavin)', unit: 'mg' },
  vitB3: { label: 'Vitamin B3 (niacin)', unit: 'mg' },
  vitB6: { label: 'Vitamin B6', unit: 'mg' },
  vitB12: { label: 'Vitamin B12', unit: 'µg' },
  vitC: { label: 'Vitamin C', unit: 'mg' },
  vitD: { label: 'Vitamin D', unit: 'µg' },
  vitE: { label: 'Vitamin E', unit: 'mg' },
  vitK: { label: 'Vitamin K', unit: 'µg' },
  calcium: { label: 'Calcium', unit: 'mg' },
  iron: { label: 'Iron', unit: 'mg' },
  magnesium: { label: 'Magnesium', unit: 'mg' },
  potassium: { label: 'Potassium', unit: 'mg' },
  zinc: { label: 'Zinc', unit: 'mg' },
  sodium: { label: 'Sodium', unit: 'mg' },
  phosphorus: { label: 'Phosphorus', unit: 'mg' },
  selenium: { label: 'Selenium', unit: 'µg' },
  folate: { label: 'Folate', unit: 'µg DFE' },
  choline: { label: 'Choline', unit: 'mg' },
}

/**
 * Adult (19–50 y) reference intakes: US Institute of Medicine / NASEM Dietary Reference Intakes
 * (RDA or AI). Sodium uses the 2019 Chronic Disease Risk Reduction intake (an upper target, not a goal).
 * Philippine PDRI (FNRI-DOST) values are planned once the edition is verified — see KNOWN_LIMITATIONS.
 */
export const MICRO_REFERENCE: Record<MicroKey, { male: number; female: number; kind: 'RDA' | 'AI' | 'CDRR' }> = {
  vitA: { male: 900, female: 700, kind: 'RDA' },
  vitB1: { male: 1.2, female: 1.1, kind: 'RDA' },
  vitB2: { male: 1.3, female: 1.1, kind: 'RDA' },
  vitB3: { male: 16, female: 14, kind: 'RDA' },
  vitB6: { male: 1.3, female: 1.3, kind: 'RDA' },
  vitB12: { male: 2.4, female: 2.4, kind: 'RDA' },
  vitC: { male: 90, female: 75, kind: 'RDA' },
  vitD: { male: 15, female: 15, kind: 'RDA' },
  vitE: { male: 15, female: 15, kind: 'RDA' },
  vitK: { male: 120, female: 90, kind: 'AI' },
  calcium: { male: 1000, female: 1000, kind: 'RDA' },
  iron: { male: 8, female: 18, kind: 'RDA' },
  magnesium: { male: 420, female: 320, kind: 'RDA' },
  potassium: { male: 3400, female: 2600, kind: 'AI' },
  zinc: { male: 11, female: 8, kind: 'RDA' },
  sodium: { male: 2300, female: 2300, kind: 'CDRR' },
  phosphorus: { male: 700, female: 700, kind: 'RDA' },
  selenium: { male: 55, female: 55, kind: 'RDA' },
  folate: { male: 400, female: 400, kind: 'RDA' },
  choline: { male: 550, female: 425, kind: 'AI' },
}

/** Tolerable Upper Intake Levels (adults, IOM). Some apply to supplemental forms only. */
export const UPPER_LIMITS: Partial<Record<MicroKey, { value: number; note?: string }>> = {
  vitA: { value: 3000, note: 'preformed vitamin A' },
  vitB3: { value: 35, note: 'from supplements and fortified foods' },
  vitB6: { value: 100 },
  vitC: { value: 2000 },
  vitD: { value: 100 },
  vitE: { value: 1000, note: 'supplemental α-tocopherol' },
  calcium: { value: 2500 },
  iron: { value: 45 },
  magnesium: { value: 350, note: 'from supplements only' },
  zinc: { value: 40 },
  selenium: { value: 400 },
  folate: { value: 1000, note: 'synthetic folic acid' },
  choline: { value: 3500 },
}

export function microTarget(key: MicroKey, sex: Sex): number {
  return MICRO_REFERENCE[key][sex]
}

export interface Serving {
  label: string
  grams: number
}

export interface Food {
  id: string
  name: string
  localName?: string
  category: 'grain' | 'protein' | 'vegetable' | 'fruit' | 'legume' | 'dairy' | 'dish' | 'snack' | 'fat' | 'beverage'
  per100g: NutrientValues
  servings: Serving[]
  source: SourceInfo
  /** Allergen tags, e.g. egg, fish, soy, dairy, gluten, peanut, shellfish. */
  allergens: string[]
  /** Diet tags, e.g. vegetarian, vegan, pescatarian, contains_pork. */
  tags: string[]
  costTier: 'low' | 'medium' | 'high'
  custom?: boolean
  barcode?: string
  updatedAt?: string
}

export const FOOD_CATEGORIES: Food['category'][] = ['grain', 'protein', 'vegetable', 'fruit', 'legume', 'dairy', 'dish', 'snack', 'fat', 'beverage']

/** Tags set by the backend on database foods (see backend nutrition/external/common.py). */
export const TAG_ALLERGENS_NOT_PROVIDED = 'allergens_not_provided'
export const TAG_DIET_UNKNOWN = 'diet_unknown'
export const TAG_INCOMPLETE = 'incomplete_nutrition'
export const TAG_MAY_CONTAIN = 'may_contain_traces'

/** Scale per-100 g values to an amount in grams, preserving unknowns as null. */
export function scaleNutrients(per100g: NutrientValues, grams: number): NutrientValues {
  if (!Number.isFinite(grams) || grams < 0) throw new Error('Amount must be a non-negative number of grams.')
  const out: NutrientValues = {}
  for (const [k, v] of Object.entries(per100g) as [NutrientKey, number | null | undefined][]) {
    out[k] = v == null ? null : (v * grams) / 100
  }
  return out
}

export interface NutrientTotal {
  value: number
  /** Number of contributing items whose value for this nutrient is unknown. */
  unknownCount: number
  /** Number of items that had a known value. */
  knownCount: number
}

export type NutrientTotals = Record<NutrientKey, NutrientTotal>

export function emptyTotals(): NutrientTotals {
  const t = {} as NutrientTotals
  for (const k of [...MACRO_KEYS, ...MICRO_KEYS]) t[k] = { value: 0, unknownCount: 0, knownCount: 0 }
  return t
}

/**
 * Sum nutrient snapshots. Missing values increment `unknownCount` instead of silently adding 0,
 * so the UI can show "at least X (n items without data)".
 */
export function aggregate(items: NutrientValues[]): NutrientTotals {
  const totals = emptyTotals()
  for (const item of items) {
    for (const k of [...MACRO_KEYS, ...MICRO_KEYS]) {
      const v = item[k]
      if (v == null) totals[k].unknownCount++
      else {
        totals[k].value += v
        totals[k].knownCount++
      }
    }
  }
  return totals
}

export interface ProgressInfo {
  consumed: number
  target: number
  remaining: number
  pct: number
}

export function progress(consumed: number, target: number): ProgressInfo {
  const pct = target > 0 ? (consumed / target) * 100 : 0
  return { consumed, target, remaining: target - consumed, pct }
}

/** Recipe: sum ingredients and divide per serving. */
export function recipePerServing(
  ingredients: { per100g: NutrientValues; grams: number }[],
  servings: number,
): NutrientValues {
  if (!(servings > 0)) throw new Error('Servings must be greater than zero.')
  const totals = aggregate(ingredients.map((i) => scaleNutrients(i.per100g, i.grams)))
  const out: NutrientValues = {}
  for (const k of [...MACRO_KEYS, ...MICRO_KEYS]) {
    const t = totals[k]
    // If no ingredient had data, the recipe value is unknown, not zero.
    out[k] = t.knownCount === 0 ? null : t.value / servings
  }
  return out
}

/** Energy check: kcal from macros (Atwater). Useful for sanity-checking imported records. */
export function atwaterKcal(n: NutrientValues): number | null {
  if (n.protein == null || n.carbs == null || n.fat == null) return null
  return n.protein * 4 + n.carbs * 4 + n.fat * 9
}

export function formatNutrient(value: number, unit: string): string {
  if (unit === 'kcal') return `${Math.round(value)}`
  if (value >= 100) return `${Math.round(value)}`
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '')
  return value.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')
}
