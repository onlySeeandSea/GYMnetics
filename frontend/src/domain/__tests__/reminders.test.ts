import { describe, expect, it } from 'vitest'
import { dueReminders, numericId, planReminders, waterTimes, type DayProgress, type ReminderInputs } from '../reminders'

const base: ReminderInputs = {
  prefs: { meals: true, water: true, supplements: true, workouts: true, frequency: 'normal' },
  mealTimes: { breakfast: '07:00', lunch: '12:00', dinner: '19:00' },
  workoutDays: [1], // Monday
  workoutTime: '18:00',
  supplements: [
    { id: 'cr', name: 'Creatine', servingsPerDay: 1, time: '08:00', active: true },
    { id: 'fo', name: 'Fish oil', servingsPerDay: 2, time: '08:00', active: true },
    { id: 'old', name: 'Old', servingsPerDay: 1, time: '09:00', active: false },
  ],
  waterTargetMl: 3000,
}
// 2026-11-30 is a Monday.
const day = (h = 0, m = 0) => new Date(2026, 10, 30, h, m)
const wholeDay = (input: ReminderInputs, progress: DayProgress | null = null) => planReminders(input, day(), day(24), () => progress)
const nothing: DayProgress = { mealsLogged: [], waterMl: 0, supplementServings: {}, workedOut: false }

describe('planReminders', () => {
  it('plans meals, water, grouped supplements and a pre-workout reminder for a training day', () => {
    const plan = wholeDay(base)
    const ids = plan.map((r) => r.id)
    expect(ids).toContain('meals:2026-11-30:breakfast')
    expect(ids).toContain('supplements:2026-11-30:08:00')
    expect(plan.find((r) => r.kind === 'supplements')!.body).toBe('Scheduled now: Creatine, Fish oil.')
    expect(ids).not.toContain('supplements:2026-11-30:09:00') // inactive
    const w = plan.find((r) => r.kind === 'workouts')!
    expect([w.at.getHours(), w.at.getMinutes()]).toEqual([17, 30])
    expect(plan.filter((r) => r.kind === 'water').map((r) => r.at.getHours())).toEqual([9, 11, 13, 15, 17, 19])
    expect(plan.map((r) => r.at.getTime())).toEqual([...plan.map((r) => r.at.getTime())].sort((a, b) => a - b))
  })

  it('skips what is already done today', () => {
    const plan = wholeDay(base, { mealsLogged: ['breakfast'], waterMl: 3000, supplementServings: { cr: 1, fo: 1 }, workedOut: true })
    const ids = plan.map((r) => r.id)
    expect(ids).not.toContain('meals:2026-11-30:breakfast')
    expect(ids).toContain('meals:2026-11-30:lunch')
    expect(plan.some((r) => r.kind === 'water')).toBe(false) // target already reached
    expect(plan.find((r) => r.kind === 'supplements')!.body).toBe('Scheduled now: Fish oil.') // 1 of 2 servings
    expect(plan.some((r) => r.kind === 'workouts')).toBe(false)
  })

  it('only sends water reminders when behind pace, and says by how much', () => {
    // Window 07:00–20:00 (13 h). At 13:00, 6/13 of 3000 ml ≈ 1385 ml expected.
    const behind = wholeDay(base, { ...nothing, waterMl: 500 }).find((r) => r.id === 'water:2026-11-30:13:00')!
    expect(behind.body).toMatch(/About 900 ml to get back on pace/)
    const onPace = wholeDay(base, { ...nothing, waterMl: 1400 })
    expect(onPace.some((r) => r.id === 'water:2026-11-30:13:00')).toBe(false)
    expect(onPace.some((r) => r.id === 'water:2026-11-30:15:00')).toBe(true)
  })

  it('never sends water reminders under a fluid restriction', () => {
    expect(wholeDay({ ...base, waterTargetMl: null }).some((r) => r.kind === 'water')).toBe(false)
  })

  it('respects each toggle and rest days', () => {
    const off = wholeDay({ ...base, prefs: { meals: false, water: false, supplements: false, workouts: false, frequency: 'normal' } })
    expect(off).toEqual([])
    const tuesday = planReminders(base, new Date(2026, 11, 1), new Date(2026, 11, 2), () => null)
    expect(tuesday.some((r) => r.kind === 'workouts')).toBe(false)
  })

  it('only returns reminders inside the window', () => {
    const plan = planReminders(base, day(12, 0), day(12, 1), () => null)
    expect(plan.map((r) => r.id)).toEqual(['meals:2026-11-30:lunch'])
  })
})

describe('waterTimes', () => {
  it('spaces reminders by frequency between breakfast and an hour after dinner', () => {
    expect(waterTimes(base.mealTimes, 'low').map((m) => m / 60)).toEqual([10, 13, 16, 19])
    expect(waterTimes(base.mealTimes, 'high')[0]).toBe(8 * 60 + 30)
    expect(waterTimes({ breakfast: '22:00', lunch: '12:00', dinner: '06:00' }, 'normal')[0]).toBe(10 * 60) // falls back to 08:00–20:00
  })
})

describe('dueReminders', () => {
  const plan = wholeDay(base)
  it('returns reminders that came due since the last check, once, and drops stale ones', () => {
    const due = dueReminders(plan, day(11, 55), day(12, 0), new Set())
    expect(due.map((r) => r.id)).toEqual(['meals:2026-11-30:lunch'])
    expect(dueReminders(plan, day(11, 55), day(12, 0), new Set(['meals:2026-11-30:lunch']))).toEqual([])
    expect(dueReminders(plan, day(6, 0), day(12, 10), new Set()).map((r) => r.id)).toEqual(['meals:2026-11-30:lunch']) // 08:00 etc. too old
    expect(dueReminders(plan, day(6, 0), day(12, 30), new Set())).toEqual([]) // lunch is now 30 min late: dropped
  })
})

describe('numericId', () => {
  it('is a stable positive 31-bit integer', () => {
    const n = numericId('water:2026-11-30:09:00')
    expect(n).toBe(numericId('water:2026-11-30:09:00'))
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThanOrEqual(0x7fffffff)
    expect(numericId('water:2026-11-30:11:00')).not.toBe(n)
  })
})
