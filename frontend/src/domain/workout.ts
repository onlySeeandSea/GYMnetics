/**
 * Workout calculations: volume, estimated 1RM, personal records and progression suggestions.
 * Suggestions are only suggestions — the user approves any change to their plan.
 */

export type TrainingMode = 'hypertrophy' | 'strength' | 'calisthenics'
export type LoadType = 'weighted' | 'bodyweight' | 'assisted' | 'weighted_bodyweight' | 'timed'

export interface SetEntry {
  reps: number
  /** External load in kg. For assisted calisthenics this is the assistance (subtracted). */
  weightKg: number
  /** Seconds, for timed holds (plank, L-sit, handstand). */
  durationSec?: number
  rpe?: number | null
  rir?: number | null
  warmup?: boolean
  completed: boolean
}

export interface ExerciseEntry {
  exerciseId: string
  loadType: LoadType
  sets: SetEntry[]
}

export interface WorkoutSession {
  id: string
  date: string // ISO
  name: string
  mode: TrainingMode
  durationMin: number
  bodyweightKg: number
  exercises: ExerciseEntry[]
  notes?: string
  demo?: boolean
  updatedAt?: string
}

export const MODE_DEFAULTS: Record<TrainingMode, { repRange: [number, number]; restSec: number; label: string; rir: string }> = {
  hypertrophy: { repRange: [8, 12], restSec: 90, label: 'Hypertrophy', rir: '1–3 RIR' },
  strength: { repRange: [3, 6], restSec: 180, label: 'Strength', rir: '2–3 RIR' },
  calisthenics: { repRange: [5, 15], restSec: 120, label: 'Calisthenics', rir: '1–3 RIR' },
}

/** Share of body weight moved in common bodyweight lifts (approximate, from published estimates). */
export const BODYWEIGHT_FACTOR: Record<string, number> = {
  'push-up': 0.64,
  'pull-up': 1,
  'chin-up': 1,
  dip: 0.95,
  'bodyweight-squat': 0.7,
  'muscle-up': 1,
  'pistol-squat': 0.85,
  'inverted-row': 0.6,
  'pike-push-up': 0.7,
}

/** Effective load lifted for one set. */
export function effectiveLoad(exerciseId: string, loadType: LoadType, set: SetEntry, bodyweightKg: number): number {
  const bw = (BODYWEIGHT_FACTOR[exerciseId] ?? 1) * bodyweightKg
  switch (loadType) {
    case 'weighted':
      return set.weightKg
    case 'bodyweight':
      return bw
    case 'weighted_bodyweight':
      return bw + set.weightKg
    case 'assisted':
      return Math.max(bw - set.weightKg, 0)
    case 'timed':
      return 0
  }
}

/** Volume load = Σ load × reps over completed working sets. */
export function exerciseVolume(e: ExerciseEntry, bodyweightKg: number): number {
  return e.sets
    .filter((s) => s.completed && !s.warmup)
    .reduce((sum, s) => sum + effectiveLoad(e.exerciseId, e.loadType, s, bodyweightKg) * s.reps, 0)
}

export function sessionVolume(s: WorkoutSession): number {
  return s.exercises.reduce((sum, e) => sum + exerciseVolume(e, s.bodyweightKg), 0)
}

export function completedSets(s: WorkoutSession): number {
  return s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.completed && !x.warmup).length, 0)
}

/** Epley estimated one-rep max. Only meaningful for reps ≤ 12. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0
  if (reps === 1) return weightKg
  return weightKg * (1 + reps / 30)
}

export interface PersonalRecord {
  exerciseId: string
  bestE1RM: number
  heaviestKg: number
  mostReps: number
  longestHoldSec: number
  date: string
}

export function personalRecords(sessions: WorkoutSession[]): Record<string, PersonalRecord> {
  const prs: Record<string, PersonalRecord> = {}
  for (const s of sessions) {
    for (const e of s.exercises) {
      for (const set of e.sets) {
        if (!set.completed || set.warmup) continue
        const load = effectiveLoad(e.exerciseId, e.loadType, set, s.bodyweightKg)
        const e1rm = e.loadType === 'timed' ? 0 : estimate1RM(load, set.reps)
        const cur = prs[e.exerciseId] ?? {
          exerciseId: e.exerciseId, bestE1RM: 0, heaviestKg: 0, mostReps: 0, longestHoldSec: 0, date: s.date,
        }
        let improved = false
        if (e1rm > cur.bestE1RM) { cur.bestE1RM = e1rm; improved = true }
        if (e.loadType === 'weighted' && set.weightKg > cur.heaviestKg) { cur.heaviestKg = set.weightKg; improved = true }
        if (set.reps > cur.mostReps) { cur.mostReps = set.reps; improved = true }
        if ((set.durationSec ?? 0) > cur.longestHoldSec) { cur.longestHoldSec = set.durationSec ?? 0; improved = true }
        if (improved) cur.date = s.date
        prs[e.exerciseId] = cur
      }
    }
  }
  return prs
}

export interface ProgressionSuggestion {
  action: 'increase_load' | 'add_reps' | 'hold' | 'reduce_load' | 'progress_variation' | 'add_time'
  message: string
  nextWeightKg?: number
}

/**
 * Double progression based on the last performance of an exercise.
 * - All working sets at/above the top of the rep range with RIR ≥ 1 → add load (or harder variation).
 * - Any set below the bottom of the range → hold or reduce.
 * - Otherwise → add reps.
 */
export function suggestProgression(
  last: ExerciseEntry | undefined,
  mode: TrainingMode,
  opts: { lowerBody?: boolean; timed?: boolean } = {},
): ProgressionSuggestion {
  if (!last) return { action: 'hold', message: 'No previous record yet. Log a session to get a suggestion.' }
  const work = last.sets.filter((s) => s.completed && !s.warmup)
  if (!work.length) return { action: 'hold', message: 'No completed working sets last time.' }

  if (opts.timed || last.loadType === 'timed') {
    const best = Math.max(...work.map((s) => s.durationSec ?? 0))
    return { action: 'add_time', message: `Best hold was ${best}s. Aim for ${best + 5}s across your sets next time.` }
  }

  const [lo, hi] = MODE_DEFAULTS[mode].repRange
  const allTop = work.every((s) => s.reps >= hi && (s.rir == null || s.rir >= 1))
  const anyBelow = work.some((s) => s.reps < lo)
  const topWeight = Math.max(...work.map((s) => s.weightKg))

  if (allTop) {
    if (last.loadType === 'bodyweight')
      return { action: 'progress_variation', message: `You hit ${hi}+ reps on every set. Try adding 2.5 kg or a harder variation.` }
    if (last.loadType === 'assisted') {
      const next = Math.max(topWeight - 5, 0)
      return { action: 'reduce_load', nextWeightKg: next, message: `Reduce assistance to ${next} kg.` }
    }
    const inc = opts.lowerBody ? 5 : 2.5
    return { action: 'increase_load', nextWeightKg: topWeight + inc, message: `All sets hit ${hi} reps. Try ${topWeight + inc} kg next session.` }
  }
  if (anyBelow) {
    const avgRir = work.reduce((a, s) => a + (s.rir ?? 2), 0) / work.length
    if (avgRir < 1 && last.loadType === 'weighted') {
      const next = Math.round(topWeight * 0.9 * 4) / 4
      return { action: 'reduce_load', nextWeightKg: next, message: `Sets fell below ${lo} reps near failure. Consider ${next} kg to stay in range.` }
    }
    return { action: 'hold', message: `Keep the same load and aim for at least ${lo} reps on every set.` }
  }
  return { action: 'add_reps', message: `Keep ${topWeight} kg and add a rep per set until you reach ${hi}.` }
}
