import { describe, expect, it } from 'vitest'
import { effectiveLoad, estimate1RM, exerciseVolume, personalRecords, suggestProgression, type ExerciseEntry, type WorkoutSession } from '../workout'

const set = (reps: number, weightKg: number, extra = {}) => ({ reps, weightKg, completed: true, rir: 2, ...extra })

describe('volume and load', () => {
  it('sums load × reps for completed working sets only', () => {
    const e: ExerciseEntry = { exerciseId: 'bench-press', loadType: 'weighted', sets: [set(10, 60), set(8, 60), { ...set(5, 40), warmup: true }, { ...set(10, 60), completed: false }] }
    expect(exerciseVolume(e, 80)).toBe(1080)
  })
  it('handles bodyweight, weighted and assisted calisthenics', () => {
    expect(effectiveLoad('pull-up', 'bodyweight', set(5, 0), 80)).toBe(80)
    expect(effectiveLoad('pull-up', 'weighted_bodyweight', set(5, 10), 80)).toBe(90)
    expect(effectiveLoad('pull-up', 'assisted', set(5, 20), 80)).toBe(60)
    expect(effectiveLoad('push-up', 'bodyweight', set(5, 0), 100)).toBeCloseTo(64)
  })
})

describe('estimate1RM (Epley)', () => {
  it('computes weight × (1 + reps/30)', () => {
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1)
    expect(estimate1RM(100, 1)).toBe(100)
    expect(estimate1RM(0, 5)).toBe(0)
  })
})

describe('personalRecords', () => {
  it('tracks best e1RM, heaviest weight and longest hold', () => {
    const sessions: WorkoutSession[] = [
      { id: '1', date: '2026-01-01', name: 'A', mode: 'strength', durationMin: 60, bodyweightKg: 80, exercises: [{ exerciseId: 'squat', loadType: 'weighted', sets: [set(5, 100)] }] },
      { id: '2', date: '2026-01-08', name: 'A', mode: 'strength', durationMin: 60, bodyweightKg: 80, exercises: [{ exerciseId: 'squat', loadType: 'weighted', sets: [set(3, 110)] }, { exerciseId: 'plank', loadType: 'timed', sets: [{ ...set(1, 0), durationSec: 75 }] }] },
    ]
    const pr = personalRecords(sessions)
    expect(pr.squat.heaviestKg).toBe(110)
    expect(pr.squat.bestE1RM).toBeCloseTo(121, 0)
    expect(pr.plank.longestHoldSec).toBe(75)
  })
})

describe('suggestProgression', () => {
  it('suggests a load increase when all sets hit the top of the range', () => {
    const s = suggestProgression({ exerciseId: 'bench-press', loadType: 'weighted', sets: [set(12, 60), set(12, 60), set(12, 60)] }, 'hypertrophy')
    expect(s.action).toBe('increase_load')
    expect(s.nextWeightKg).toBe(62.5)
  })
  it('uses bigger jumps for lower body', () => {
    expect(suggestProgression({ exerciseId: 'squat', loadType: 'weighted', sets: [set(6, 100), set(6, 100)] }, 'strength', { lowerBody: true }).nextWeightKg).toBe(105)
  })
  it('suggests adding reps inside the range', () => {
    expect(suggestProgression({ exerciseId: 'x', loadType: 'weighted', sets: [set(10, 60), set(9, 60)] }, 'hypertrophy').action).toBe('add_reps')
  })
  it('suggests reducing assistance for assisted calisthenics', () => {
    const s = suggestProgression({ exerciseId: 'assisted-pull-up', loadType: 'assisted', sets: [set(15, 20), set(15, 20)] }, 'calisthenics')
    expect(s.action).toBe('reduce_load')
    expect(s.nextWeightKg).toBe(15)
  })
  it('holds without history', () => {
    expect(suggestProgression(undefined, 'strength').action).toBe('hold')
  })
})
