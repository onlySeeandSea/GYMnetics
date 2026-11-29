import { beforeEach, describe, expect, it } from 'vitest'
import { useApp, type AppState } from '@/store/useApp'
import { collectChanges, mergeResponse, remoteWins, type SyncResponse } from '../syncEngine'

const profile = { name: 'J', age: 28, sex: 'male' as const, heightCm: 172, weightKg: 78, targetWeightKg: 72, activityLevel: 'moderate' as const, trainingDaysPerWeek: 4, experience: 'intermediate' as const, goal: 'fat_loss' as const, bodyFatPct: null }
const s = () => useApp.getState()
const resp = (p: Partial<SyncResponse> = {}): SyncResponse => ({ server_time: '2030-01-01T00:00:00Z', changes: {}, deletes: [], rejected: [], ...p })

beforeEach(() => { localStorage.clear(); s().resetAll() })

describe('collectChanges', () => {
  it('collects every real record on the first sync and skips demo records', () => {
    s().setProfile(profile)
    s().logWater(500)
    s().logWeight(78)
    s().loadDemo({ weights: [{ id: 'd1', date: '2026-01-01', kg: 80, demo: true }] })
    const req = collectChanges(s())
    expect(req.since).toBeNull()
    expect(req.changes.waterLogs).toHaveLength(1)
    expect(req.changes.weights).toHaveLength(1)
    expect(req.changes.profile?.[0]).toMatchObject({ id: 'profile', weightKg: 78 })
    expect(req.changes.settings?.map((x) => x.id).sort()).toEqual(['app', 'personalization'])
  })

  it('after a sync, only records changed since the push are sent', () => {
    s().logWater(250)
    const pushedAt = new Date(Date.now() + 1000).toISOString()
    s().applySynced(mergeResponse(s(), resp(), pushedAt))
    expect(collectChanges(s()).changes).toEqual({})
    s().applySynced({ sync: { ...s().sync, pushedUpTo: new Date(Date.now() - 1000).toISOString() } })
    s().logWater(300)
    expect(collectChanges(s()).changes.waterLogs).toHaveLength(2)
  })

  it('deletions become tombstones that are cleared once delivered', () => {
    s().logWater(250)
    const id = s().waterLogs[0].id
    s().removeWaterLog(id)
    expect(collectChanges(s()).deletes).toEqual([expect.objectContaining({ collection: 'waterLogs', id })])
    s().applySynced(mergeResponse(s(), resp(), new Date(Date.now() + 1000).toISOString()))
    expect(s().tombstones).toEqual([])
  })
})

describe('mergeResponse', () => {
  it('adds records from another device and applies remote deletions', () => {
    s().logWater(250)
    const localId = s().waterLogs[0].id
    const patch = mergeResponse(s(), resp({
      changes: { waterLogs: [{ id: 'remote', date: '2026-11-29', at: '2026-11-29T01:00:00Z', ml: 700, updatedAt: '2026-11-29T01:00:00Z' }] },
      deletes: [{ collection: 'waterLogs', id: localId }],
    }), new Date().toISOString())
    expect((patch.waterLogs as AppState['waterLogs']).map((w) => w.id)).toEqual(['remote'])
    expect(patch.sync?.serverCursor).toBe('2030-01-01T00:00:00Z')
  })

  it('keeps the local copy when it is newer (last write wins)', () => {
    s().logWeight(80, '2026-11-29')
    const w = s().weights[0]
    const patch = mergeResponse(s(), resp({ changes: { weights: [{ ...w, kg: 70, updatedAt: '2000-01-01T00:00:00Z' }] } }), new Date().toISOString())
    expect((patch.weights as AppState['weights'])[0].kg).toBe(80)
  })

  it('restores profile and preferences on a fresh device', () => {
    const patch = mergeResponse(s(), resp({ changes: {
      profile: [{ ...profile, id: 'profile', updatedAt: '2026-11-29T00:00:00Z' }],
      settings: [{ id: 'personalization', allergies: ['fish'], updatedAt: '2030-01-01T00:00:00Z' }, { id: 'app', theme: 'light', widgets: s().widgets, hydration: s().hydration, activeRoutineId: 'upper-lower', updatedAt: '2030-01-01T00:00:00Z' }],
    } }), new Date().toISOString())
    expect(patch.profile).toMatchObject({ goal: 'fat_loss' })
    expect(patch.profile).not.toHaveProperty('id')
    expect(patch.personalization?.allergies).toEqual(['fish'])
    expect(patch.theme).toBe('light')
    expect(patch.activeRoutineId).toBe('upper-lower')
  })

  it('compares timestamps as instants, not strings', () => {
    expect(remoteWins('2026-11-29T05:00:00.123Z', '2026-11-29T05:00:00.123456+00:00')).toBe(true)
    expect(remoteWins('2026-11-29T06:00:00Z', '2026-11-29T05:00:00+00:00')).toBe(false)
    expect(remoteWins(undefined, '2026-11-29T05:00:00Z')).toBe(true)
  })
})

describe('store bookkeeping', () => {
  it('re-logging weight on the same day updates the same record', () => {
    s().logWeight(80, '2026-11-29')
    const id = s().weights[0].id
    s().logWeight(79.5, '2026-11-29')
    expect(s().weights).toHaveLength(1)
    expect(s().weights[0]).toMatchObject({ id, kg: 79.5 })
  })
  it('settings changes are stamped so they sync', () => {
    const before = s().settingsUpdatedAt
    s().setTheme('light')
    expect(s().settingsUpdatedAt > before).toBe(true)
  })
})
