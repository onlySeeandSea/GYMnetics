/**
 * Hydration estimate. This is a starting estimate, not a universal requirement.
 * Base: 35 ml per kg body weight (common clinical heuristic for healthy adults),
 * plus exercise sweat losses and climate adjustments the user controls.
 */

export interface HydrationInputs {
  weightKg: number
  exerciseMinutes: number
  sweatRate: 'low' | 'average' | 'high'
  climate: 'temperate' | 'hot_humid'
  /** User reports a medical fluid restriction (e.g. kidney or heart condition). */
  fluidRestricted: boolean
  /** Doctor-provided daily limit, if restricted. */
  restrictionMl?: number | null
}

export const SWEAT_ML_PER_HOUR = { low: 400, average: 600, high: 900 } as const
export const HOT_CLIMATE_EXTRA_ML = 500
export const BASE_ML_PER_KG = 35

export interface HydrationTarget {
  targetMl: number | null
  breakdown: { label: string; ml: number }[]
  note: string
}

export function hydrationTarget(i: HydrationInputs): HydrationTarget {
  if (i.fluidRestricted) {
    return {
      targetMl: i.restrictionMl ?? null,
      breakdown: [],
      note: i.restrictionMl
        ? 'Using the fluid limit you entered from your clinician. GYMnetics will not suggest exceeding it.'
        : 'You indicated a medical fluid restriction. Enter the limit your clinician gave you; no automatic target is set.',
    }
  }
  const base = Math.round(i.weightKg * BASE_ML_PER_KG)
  const exercise = Math.round((Math.max(i.exerciseMinutes, 0) / 60) * SWEAT_ML_PER_HOUR[i.sweatRate])
  const climate = i.climate === 'hot_humid' ? HOT_CLIMATE_EXTRA_ML : 0
  const breakdown = [
    { label: `Base (${BASE_ML_PER_KG} ml × ${i.weightKg} kg)`, ml: base },
    { label: `Exercise (${i.exerciseMinutes} min, ${i.sweatRate} sweat rate)`, ml: exercise },
    { label: 'Hot / humid climate', ml: climate },
  ]
  return {
    targetMl: base + exercise + climate,
    breakdown,
    note: 'Estimate from body weight, training and climate. About 20% of daily water usually comes from food. Adjust to thirst and urine colour.',
  }
}
