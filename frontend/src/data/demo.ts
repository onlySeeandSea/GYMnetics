import { scaleNutrients } from '@/domain/nutrients'
import type { WorkoutSession } from '@/domain/workout'
import type { AppState, FoodLog, Meal } from '@/store/useApp'
import { SAMPLE_FOODS } from './foods'
import { addDays, todayISO, uid } from '@/lib/utils'

/**
 * DEMO DATA GENERATOR. Every record is flagged `demo: true` and shown with a "Demo" badge.
 * Deterministic pseudo-random so the charts look the same between loads.
 */
export function buildDemoData(startWeightKg = 78): Partial<AppState> {
  let seed = 42
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const today = todayISO()
  const days = 42

  const weights = Array.from({ length: days }, (_, i) => {
    const date = addDays(today, -(days - 1 - i))
    const trend = startWeightKg - i * 0.06
    return { id: uid(), date, kg: Math.round((trend + (rand() - 0.5) * 1.2) * 10) / 10, demo: true }
  })

  const measurements = [0, 14, 28, 41].map((offset, i) => ({
    id: uid(), date: addDays(today, -(days - 1 - offset)), waist: 86 - i * 0.7, chest: 101 + i * 0.3, arms: 35 + i * 0.2, thighs: 57 + i * 0.1, bodyFatPct: null, demo: true,
  }))

  const plan: [Meal, string, number, number][] = [
    ['breakfast', 'egg-boiled', 100, 7],
    ['breakfast', 'rice-white', 158, 7],
    ['lunch', 'chicken-breast', 120, 12],
    ['lunch', 'rice-white', 186, 12],
    ['lunch', 'kangkong', 100, 12],
    ['snack', 'banana', 118, 16],
    ['dinner', 'tilapia', 150, 19],
    ['dinner', 'monggo', 202, 19],
    ['dinner', 'rice-brown', 195, 19],
  ]
  const foodLogs: FoodLog[] = []
  for (let d = 1; d <= 13; d++) {
    const date = addDays(today, -d)
    for (const [meal, foodId, grams, hour] of plan) {
      if (rand() < 0.15) continue
      const f = SAMPLE_FOODS.find((x) => x.id === foodId)!
      const at = new Date(date + `T${String(hour).padStart(2, '0')}:${rand() < 0.5 ? '15' : '40'}:00`).toISOString()
      foodLogs.push({ id: uid(), date, at, meal, foodId, foodName: f.name, servingLabel: `${grams} g`, grams, nutrients: scaleNutrients(f.per100g, grams), sourceLabel: f.source.label, demo: true })
    }
  }

  const workouts: WorkoutSession[] = []
  const rotation = [
    { name: 'Push', ex: [['bench-press', 60], ['ohp', 37.5], ['lateral-raise', 8]] },
    { name: 'Pull', ex: [['deadlift', 100], ['barbell-row', 55], ['pull-up', 0]] },
    { name: 'Legs', ex: [['squat', 80], ['rdl', 70], ['calf-raise', 60]] },
  ] as const
  let r = 0
  for (let d = 40; d >= 1; d -= 2) {
    const day = rotation[r % 3]
    const cycle = Math.floor(r / 3)
    r++
    const date = addDays(today, -d)
    workouts.push({
      id: uid(), date: new Date(date + 'T18:30:00').toISOString(), name: day.name, mode: 'hypertrophy', durationMin: 55 + Math.round(rand() * 20), bodyweightKg: startWeightKg, demo: true,
      exercises: day.ex.map(([exerciseId, w]) => ({
        exerciseId,
        loadType: exerciseId === 'pull-up' ? 'bodyweight' : 'weighted',
        sets: Array.from({ length: 3 }, () => ({ reps: exerciseId === 'pull-up' ? 6 + Math.floor(cycle / 3) : 8 + Math.floor(rand() * 3), weightKg: w === 0 ? 0 : w + cycle * 2.5, rir: 2, rpe: 8, completed: true })),
      })),
    })
  }

  const waterLogs = Array.from({ length: 13 }, (_, i) => ({ id: uid(), date: addDays(today, -(i + 1)), at: new Date().toISOString(), ml: 1800 + Math.round(rand() * 1400), demo: true }))

  return { weights, measurements, foodLogs, workouts, waterLogs }
}
