import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '@/store/useApp'
import { buildDemoData } from '@/data/demo'
import { BackupError, buildBackup, describeRestore, mergeBackup, parseBackup } from '../backup'

const st = () => useApp.getState()
const profile = { name: 'A', age: 30, sex: 'male' as const, heightCm: 170, weightKg: 70, targetWeightKg: 68, activityLevel: 'moderate' as const, trainingDaysPerWeek: 3, experience: 'beginner' as const, goal: 'fat_loss' as const }

describe('backup', () => {
  beforeEach(() => { localStorage.clear(); st().resetAll() })

  it('round-trips everything you logged, without demo records', () => {
    st().setProfile(profile)
    st().logWater(500)
    st().logWeight(70.2, '2026-11-20')
    st().logSleep({ date: '2026-11-28', bedtime: '23:00', wakeTime: '06:30', quality: 4 })
    st().loadDemo(buildDemoData())
    const text = JSON.stringify(buildBackup(st()))
    const b = parseBackup(text)
    expect(b.collections.waterLogs).toHaveLength(1)
    expect(b.collections.weights.map((w) => w.kg)).toEqual([70.2])
    expect(b.collections.sleepLogs).toHaveLength(1)
    expect(b.collections.workouts).toHaveLength(0) // demo only
    expect(b.profile?.age).toBe(30)

    st().resetAll()
    const { patch, summary } = mergeBackup(st(), b)
    st().applySynced(patch)
    expect(summary).toMatchObject({ added: 3, updated: 0, profile: true })
    expect(st().waterLogs[0].ml).toBe(500)
    expect(st().sleepLogs[0].wakeTime).toBe('06:30')
    expect(st().profile?.weightKg).toBe(70)
    expect(describeRestore(summary)).toBe('Backup restored: 3 records added, 0 updated, body profile restored.')
  })

  it('merges without deleting, and keeps the newer copy of a record', () => {
    st().logWeight(70, '2026-11-01')
    const old = parseBackup(JSON.stringify(buildBackup(st())))
    const id = st().weights[0].id
    // Edited on the device after the backup was made.
    st().applySynced({ weights: [{ ...st().weights[0], kg: 69.5, updatedAt: new Date(Date.now() + 1000).toISOString() }] })
    st().logWeight(69, '2026-11-10')
    const { patch, summary } = mergeBackup(st(), old)
    expect(summary).toMatchObject({ added: 0, updated: 0, unchanged: 1 })
    expect(patch.weights).toBeUndefined()
    expect(st().weights.find((w) => w.id === id)?.kg).toBe(69.5)
    expect(st().weights).toHaveLength(2)
  })

  it('stamps restored records so they sync, and clears their tombstones', () => {
    st().logWater(250)
    const b = parseBackup(JSON.stringify(buildBackup(st())))
    const id = st().waterLogs[0].id
    st().removeWaterLog(id)
    expect(st().tombstones.some((t) => t.id === id)).toBe(true)
    const now = new Date('2030-01-01T00:00:00Z')
    const { patch } = mergeBackup(st(), b, now)
    st().applySynced(patch)
    expect(st().waterLogs[0]).toMatchObject({ id, updatedAt: now.toISOString() })
    expect(st().tombstones.some((t) => t.id === id)).toBe(false)
  })

  it('does not restore learned behaviour while personalization is off', () => {
    st().logWater(250)
    const b = { ...buildBackup(st()), events: [{ type: 'food_logged' as const, foodId: 'x', meal: 'lunch', at: '2026-11-01T12:00:00Z' }] }
    st().setPersonalization({ enabled: false })
    expect(mergeBackup(st(), parseBackup(JSON.stringify(b))).patch.events).toBeUndefined()
  })

  it('accepts the older export layout', () => {
    const legacy = { exportedAt: '2026-11-01T00:00:00Z', profile, waterLogs: [{ id: 'w1', date: '2026-11-01', at: '2026-11-01T08:00:00Z', ml: 300 }] }
    const b = parseBackup(JSON.stringify(legacy))
    expect(b.format).toBe(0)
    expect(b.collections.waterLogs).toHaveLength(1)
  })

  it('rejects files it cannot use, with a plain reason, before changing anything', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError)
    expect(() => parseBackup('{"hello":1}')).toThrow(/isn't a GYMnetics backup/)
    expect(() => parseBackup(JSON.stringify({ app: 'gymnetics', format: 99, collections: {} }))).toThrow(/newer version/)
    const bad = { app: 'gymnetics', format: 1, collections: { weights: [{ id: 'a', date: '2026-11-01', kg: 'heavy' }] } }
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/record 1 in "weights" is incomplete/)
    expect(() => parseBackup(JSON.stringify({ app: 'gymnetics', format: 1, collections: { workouts: {} } }))).toThrow(/isn't a list/)
  })
})
