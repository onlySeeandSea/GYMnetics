// Training analysis on top of the workout log: weekly hard sets per muscle group, stalled lifts, and the schedule the
// user actually keeps. Pure functions; exercise metadata is passed in.
//
// Volume reference (hypertrophy): about 10–20 hard sets per muscle group per week. Schoenfeld, Ogborn & Krieger 2017
// (J Sports Sci) found a dose-response up to at least 10 weekly sets; Baz-Valle et al. 2022 reported benefits in the
// 12–20 range. Sets count fully for the exercise's first-listed muscle and half for the others (fractional counting).

import { estimate1RM, type ExerciseEntry, type WorkoutSession } from './workout'

export const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]
export const WEEKLY_SETS_RANGE = { low: 10, high: 20 } as const

const GROUP_OF: Record<string, MuscleGroup> = {
  Chest: 'Chest', 'Upper chest': 'Chest',
  Lats: 'Back', 'Upper back': 'Back', Back: 'Back',
  'Front delts': 'Shoulders', 'Side delts': 'Shoulders', 'Rear delts': 'Shoulders', Shoulders: 'Shoulders',
  Biceps: 'Biceps', Triceps: 'Triceps', Quads: 'Quads', Hamstrings: 'Hamstrings', Glutes: 'Glutes', Calves: 'Calves',
  Core: 'Core', 'Hip flexors': 'Core', Abs: 'Core', Obliques: 'Core',
}

/** Group → share of a set credited to it, for an exercise's muscle list (first = primary). */
export function muscleShares(muscles: string[]): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {}
  muscles.forEach((m, i) => {
    const g = GROUP_OF[m]
    if (!g) return
    out[g] = Math.max(out[g] ?? 0, i === 0 ? 1 : 0.5)
  })
  return out
}

const hardSets = (e: ExerciseEntry) => e.sets.filter((s) => s.completed && !s.warmup).length

/** Hard sets per muscle group for sessions in [from, to). */
export function weeklySets(workouts: WorkoutSession[], musclesOf: (exerciseId: string) => string[] | undefined, from: Date, to: Date): Record<MuscleGroup, number> {
  const totals = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>
  for (const w of workouts) {
    const t = new Date(w.date).getTime()
    if (!(t >= from.getTime() && t < to.getTime())) continue
    for (const e of w.exercises) {
      const shares = muscleShares(musclesOf(e.exerciseId) ?? [])
      const n = hardSets(e)
      for (const [g, k] of Object.entries(shares) as [MuscleGroup, number][]) totals[g] += n * k
    }
  }
  return totals
}

export type VolumeStatus = 'none' | 'low' | 'in_range' | 'high'
export function volumeStatus(sets: number): VolumeStatus {
  if (sets === 0) return 'none'
  if (sets < WEEKLY_SETS_RANGE.low) return 'low'
  if (sets <= WEEKLY_SETS_RANGE.high) return 'in_range'
  return 'high'
}

export interface StallResult {
  stalled: boolean
  sessions: number
  message?: string
}

/**
 * A weighted lift is stalled when its best estimated 1RM in the last 3 sessions is no better (within 1 %) than the
 * best before them. Needs at least 5 sessions so normal day-to-day noise doesn't trigger it.
 */
export function detectStall(history: ExerciseEntry[], substitutionName?: string): StallResult {
  const best = (e: ExerciseEntry) => Math.max(0, ...e.sets.filter((s) => s.completed && !s.warmup && s.weightKg > 0 && s.reps > 0).map((s) => estimate1RM(s.weightKg, s.reps)))
  const scored = history.filter((e) => e.loadType === 'weighted' || e.loadType === 'weighted_bodyweight').map(best).filter((x) => x > 0)
  if (scored.length < 5) return { stalled: false, sessions: scored.length }
  const recent = Math.max(...scored.slice(-3))
  const before = Math.max(...scored.slice(0, -3))
  if (recent > before * 1.01) return { stalled: false, sessions: scored.length }
  const swap = substitutionName ? `, or switch to ${substitutionName} for a few weeks` : ''
  return { stalled: true, sessions: scored.length, message: `No strength gain in your last 3 sessions. Try a lighter week at about 90 % of your working weight${swap}. Check sleep and protein too.` }
}

export interface SchedulePattern {
  days: number[] // 0 = Sunday, sorted
  startTime: string // HH:MM, rounded to 15 min
  sessions: number
}

/**
 * The schedule the user actually keeps, from workouts in the last `weeks` weeks: weekdays trained in at least half of
 * those weeks, and the median start time. Null with fewer than 6 sessions.
 */
export function schedulePattern(sessions: { at: string; durationMin?: number }[], now: Date, weeks = 6): SchedulePattern | null {
  const since = now.getTime() - weeks * 7 * 86_400_000
  const recent = sessions.filter((s) => { const t = new Date(s.at).getTime(); return t >= since && t <= now.getTime() })
  if (recent.length < 6) return null
  const dayCount = new Map<number, number>()
  const starts: number[] = []
  for (const s of recent) {
    const start = new Date(new Date(s.at).getTime() - (s.durationMin ?? 0) * 60_000)
    dayCount.set(start.getDay(), (dayCount.get(start.getDay()) ?? 0) + 1)
    starts.push(start.getHours() * 60 + start.getMinutes())
  }
  const days = [...dayCount].filter(([, n]) => n >= weeks / 2).map(([d]) => d).sort((a, b) => a - b)
  if (!days.length) return null
  starts.sort((a, b) => a - b)
  const mid = Math.round(starts[Math.floor(starts.length / 2)] / 15) * 15
  return { days, startTime: `${String(Math.floor(mid / 60) % 24).padStart(2, '0')}:${String(mid % 60).padStart(2, '0')}`, sessions: recent.length }
}
