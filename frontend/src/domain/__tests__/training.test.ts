import { describe, expect, it } from 'vitest'
import { detectStall, muscleShares, schedulePattern, volumeStatus, weeklySets } from '../training'
import type { ExerciseEntry, SetEntry, WorkoutSession } from '../workout'

const set = (weightKg: number, reps: number, extra: Partial<SetEntry> = {}): SetEntry => ({ weightKg, reps, completed: true, ...extra })
const entry = (exerciseId: string, sets: SetEntry[], loadType: ExerciseEntry['loadType'] = 'weighted'): ExerciseEntry => ({ exerciseId, loadType, sets })
const session = (date: string, exercises: ExerciseEntry[]): WorkoutSession => ({
  id: date, date, name: 'Test', mode: 'hypertrophy', durationMin: 60, bodyweightKg: 70, exercises,
})
const MUSCLES: Record<string, string[]> = {
  bench: ['Chest', 'Triceps', 'Front delts'],
  row: ['Upper back', 'Lats', 'Biceps'],
  mystery: ['Forearms'],
}
const musclesOf = (id: string) => MUSCLES[id]

describe('muscleShares', () => {
  it('credits the first-listed muscle fully and the others half', () => {
    expect(muscleShares(['Chest', 'Triceps', 'Front delts'])).toEqual({ Chest: 1, Triceps: 0.5, Shoulders: 0.5 })
  })
  it('does not double-count two muscles in the same group', () => {
    expect(muscleShares(['Upper back', 'Lats', 'Biceps'])).toEqual({ Back: 1, Biceps: 0.5 })
  })
  it('ignores muscles it has no group for', () => {
    expect(muscleShares(['Forearms'])).toEqual({})
  })
})

describe('weeklySets', () => {
  const from = new Date(2026, 10, 23) // Mon
  const to = new Date(2026, 10, 30)
  it('counts completed working sets only, with fractional credit', () => {
    const w = [session(new Date(2026, 10, 24, 18).toISOString(), [
      entry('bench', [set(40, 10, { warmup: true }), set(60, 8), set(60, 8), set(60, 7), set(60, 6, { completed: false })]),
      entry('row', [set(50, 10), set(50, 10)]),
    ])]
    const t = weeklySets(w, musclesOf, from, to)
    expect(t.Chest).toBe(3)
    expect(t.Triceps).toBe(1.5)
    expect(t.Shoulders).toBe(1.5)
    expect(t.Back).toBe(2)
    expect(t.Biceps).toBe(1)
    expect(t.Quads).toBe(0)
  })
  it('only counts sessions inside the week', () => {
    const w = [
      session(new Date(2026, 10, 22, 18).toISOString(), [entry('bench', [set(60, 8)])]), // the Sunday before
      session(new Date(2026, 10, 30, 0, 0).toISOString(), [entry('bench', [set(60, 8)])]), // next Monday, excluded
      session(new Date(2026, 10, 29, 23, 59).toISOString(), [entry('bench', [set(60, 8)])]),
    ]
    expect(weeklySets(w, musclesOf, from, to).Chest).toBe(1)
  })
  it('skips exercises with no known muscles', () => {
    const w = [session(new Date(2026, 10, 24).toISOString(), [entry('mystery', [set(10, 10)]), entry('gone', [set(10, 10)])])]
    expect(Object.values(weeklySets(w, musclesOf, from, to)).every((n) => n === 0)).toBe(true)
  })
})

describe('volumeStatus', () => {
  it('maps against the 10–20 sets reference', () => {
    expect(volumeStatus(0)).toBe('none')
    expect(volumeStatus(9.5)).toBe('low')
    expect(volumeStatus(10)).toBe('in_range')
    expect(volumeStatus(20)).toBe('in_range')
    expect(volumeStatus(20.5)).toBe('high')
  })
})

describe('detectStall', () => {
  const hist = (...weights: number[]) => weights.map((w) => entry('bench', [set(w, 5)]))
  it('needs at least 5 sessions', () => {
    expect(detectStall(hist(60, 60, 60, 60))).toEqual({ stalled: false, sessions: 4 })
  })
  it('flags a lift with no gain in the last 3 sessions', () => {
    const r = detectStall(hist(55, 60, 60, 60, 60), 'Dumbbell bench press')
    expect(r.stalled).toBe(true)
    expect(r.message).toMatch(/90 %/)
    expect(r.message).toMatch(/Dumbbell bench press/)
  })
  it('does not flag a lift that is still improving', () => {
    expect(detectStall(hist(50, 52.5, 55, 57.5, 60)).stalled).toBe(false)
  })
  it('treats gains under 1 % as no gain', () => {
    expect(detectStall(hist(100, 100, 100, 100.5, 100.5)).stalled).toBe(true)
  })
  it('ignores bodyweight, timed and warm-up-only sessions', () => {
    const bw = Array.from({ length: 6 }, () => entry('pullup', [set(0, 8)], 'bodyweight'))
    expect(detectStall(bw).sessions).toBe(0)
    const warm = [...hist(60, 60, 60, 60), entry('bench', [set(80, 5, { warmup: true })])]
    expect(detectStall(warm).sessions).toBe(4)
  })
})

describe('schedulePattern', () => {
  const now = new Date(2026, 10, 29, 12) // Sun 29 Nov 2026
  // Ends at 19:00 after 60 min, so starts at 18:00.
  const at = (y: number, m: number, d: number, h = 19) => ({ at: new Date(y, m, d, h).toISOString(), durationMin: 60 })
  const tueThu = [3, 5, 10, 12, 17, 19, 24, 26].map((d) => at(2026, 10, d)) // Tue/Thu in November

  it('returns null with fewer than 6 sessions', () => {
    expect(schedulePattern(tueThu.slice(0, 5), now)).toBeNull()
  })
  it('finds the weekdays trained in at least half the weeks and the median start time', () => {
    const p = schedulePattern([...tueThu, at(2026, 10, 7, 10)], now) // one Saturday doesn't make a pattern
    expect(p).toEqual({ days: [2, 4], startTime: '18:00', sessions: 9 })
  })
  it('ignores sessions outside the window', () => {
    const old = [1, 2, 3, 4, 5, 6, 7].map((d) => at(2026, 7, d))
    expect(schedulePattern(old, now)).toBeNull()
  })
  it('rounds the start time to 15 minutes', () => {
    const xs = tueThu.map((s) => ({ ...s, durationMin: 53 })) // starts 18:07
    expect(schedulePattern(xs, now)?.startTime).toBe('18:00')
    const ys = tueThu.map((s) => ({ ...s, durationMin: 50 })) // starts 18:10
    expect(schedulePattern(ys, now)?.startTime).toBe('18:15')
  })
})
