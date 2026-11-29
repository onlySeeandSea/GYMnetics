import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../useApp'
import { buildDemoData } from '@/data/demo'
import type { WorkoutSession } from '@/domain/workout'

const w = (id: string, date: string): WorkoutSession => ({ id, date, name: id, mode: 'hypertrophy', durationMin: 45, bodyweightKg: 70, exercises: [] })

describe('workout ordering', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll() })

  it('keeps workouts newest first after loading demo data', () => {
    useApp.getState().saveWorkout(w('mine', new Date().toISOString()))
    useApp.getState().loadDemo(buildDemoData())
    const dates = useApp.getState().workouts.map((x) => x.date)
    expect(dates).toEqual([...dates].sort().reverse())
    expect(useApp.getState().workouts[0].id).toBe('mine')
  })
  it('places a back-dated workout by its date', () => {
    useApp.getState().saveWorkout(w('new', '2026-11-20T10:00:00.000Z'))
    useApp.getState().saveWorkout(w('old', '2026-11-01T10:00:00.000Z'))
    expect(useApp.getState().workouts.map((x) => x.id)).toEqual(['new', 'old'])
  })
})
