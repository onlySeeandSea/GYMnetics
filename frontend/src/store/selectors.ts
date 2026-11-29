import { calculateTargets, type BodyTargets } from '@/domain/body'
import { aggregate, type Food, type NutrientTotals } from '@/domain/nutrients'
import { hydrationTarget } from '@/domain/hydration'
import { SAMPLE_FOODS } from '@/data/foods'
import { ROUTINE_TEMPLATES } from '@/data/exercises'
import type { AppState } from './useApp'

export function allFoods(s: Pick<AppState, 'customFoods'>): Food[] {
  return [...SAMPLE_FOODS, ...s.customFoods]
}

export function foodById(s: Pick<AppState, 'customFoods'>, id: string): Food | undefined {
  return allFoods(s).find((f) => f.id === id)
}

export function targetsOf(s: Pick<AppState, 'profile'>): BodyTargets | null {
  if (!s.profile) return null
  try {
    return calculateTargets(s.profile)
  } catch {
    return null
  }
}

/** Food logs + supplement logs for a day. Supplements are only counted here, once. */
export function dailyTotals(s: Pick<AppState, 'foodLogs' | 'supplementLogs'>, date: string): NutrientTotals {
  const foods = s.foodLogs.filter((l) => l.date === date).map((l) => l.nutrients)
  const sups = s.supplementLogs.filter((l) => l.date === date).map((l) => l.nutrients)
  // Supplements only report what's on their label; missing nutrients there are not "unknown food data",
  // so they are excluded from unknown counts by filling only keys they define.
  const totals = aggregate(foods)
  for (const n of sups) for (const [k, v] of Object.entries(n)) if (v != null) totals[k as keyof NutrientTotals].value += v
  return totals
}

export function waterToday(s: Pick<AppState, 'waterLogs'>, date: string): number {
  return s.waterLogs.filter((w) => w.date === date).reduce((a, w) => a + w.ml, 0)
}

export function hydrationTargetOf(s: Pick<AppState, 'profile' | 'hydration'>) {
  return hydrationTarget({ ...s.hydration, weightKg: s.profile?.weightKg ?? 70 })
}

export function allRoutines(s: Pick<AppState, 'customRoutines'>) {
  return [...ROUTINE_TEMPLATES, ...s.customRoutines]
}
