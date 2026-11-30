import type { AppSettings, AppState, ListCollection, Tombstone } from '@/store/useApp'
import { LIST_COLLECTIONS } from '@/store/useApp'

/**
 * Offline-first sync engine (pure functions — tested in __tests__/syncEngine.test.ts).
 *
 * Push: every non-demo record whose `updatedAt` is newer than the last push, plus tombstones.
 * Pull: the server returns everything written since our last `server_time` cursor.
 * Merge: last write wins by `updatedAt`; deletions remove local records.
 */

export interface SyncRequest {
  since: string | null
  changes: Record<string, Record<string, unknown>[]>
  deletes: Tombstone[]
}

export interface SyncResponse {
  server_time: string
  changes: Record<string, Record<string, unknown>[]>
  deletes: { collection: string; id: string }[]
  rejected: { collection: string; id: string | null; reason: string }[]
}

type Rec = { id: string; updatedAt?: string; demo?: boolean }

const ts = (v?: string | null) => (v ? Date.parse(v) : NaN)
/** Should a record stamped `a` be pushed given cursor `b`? Unstamped or never-pushed → yes. */
const newer = (a?: string, b?: string | null) => !b || !a || !(ts(a) <= ts(b))
/** Remote copy replaces local unless local is strictly newer. */
export const remoteWins = (localTs?: string, remoteTs?: string) => !localTs || !remoteTs || !(ts(localTs) > ts(remoteTs))

export function appSettingsOf(s: AppState): AppSettings {
  return { theme: s.theme, widgets: s.widgets, hydration: s.hydration, activeRoutineId: s.activeRoutineId, units: s.units, updatedAt: s.settingsUpdatedAt }
}

export function collectChanges(s: AppState): SyncRequest {
  const since = s.sync.pushedUpTo
  const changes: SyncRequest['changes'] = {}
  for (const c of LIST_COLLECTIONS) {
    const recs = (s[c] as Rec[]).filter((r) => !r.demo && newer(r.updatedAt, since))
    if (recs.length) changes[c] = recs as unknown as Record<string, unknown>[]
  }
  if (s.profile && newer(s.profile.updatedAt, since)) changes.profile = [{ ...s.profile, id: 'profile' }]
  const settings: Record<string, unknown>[] = []
  if (newer(s.personalization.updatedAt, since)) settings.push({ ...s.personalization, id: 'personalization' })
  if (newer(s.settingsUpdatedAt, since)) settings.push({ ...appSettingsOf(s), id: 'app' })
  if (settings.length) changes.settings = settings
  return { since: s.sync.serverCursor, changes, deletes: s.tombstones }
}

/** Merge a server response into local state. `pushedAt` is when collectChanges ran. */
export function mergeResponse(s: AppState, res: SyncResponse, pushedAt: string): Partial<AppState> {
  const patch: Partial<AppState> = {}
  const deleted = new Map<string, Set<string>>()
  for (const d of res.deletes) {
    if (!deleted.has(d.collection)) deleted.set(d.collection, new Set())
    deleted.get(d.collection)!.add(d.id)
  }

  for (const c of LIST_COLLECTIONS) {
    const incoming = (res.changes[c] ?? []) as unknown as Rec[]
    const gone = deleted.get(c)
    if (!incoming.length && !gone) continue
    const byId = new Map((s[c] as Rec[]).map((r) => [r.id, r]))
    for (const r of incoming) {
      const local = byId.get(r.id)
      if (!local || remoteWins(local.updatedAt, r.updatedAt)) byId.set(r.id, r)
    }
    gone?.forEach((id) => byId.delete(id))
    let list = [...byId.values()]
    if (c === 'weights' || c === 'measurements') list = list.sort((a, b) => String((a as { date?: string }).date).localeCompare(String((b as { date?: string }).date)))
    if (c === 'foodLogs' || c === 'workouts') list = list.sort((a, b) => String((b as { date?: string }).date).localeCompare(String((a as { date?: string }).date)))
    ;(patch as Record<ListCollection, unknown>)[c] = list
  }

  const prof = res.changes.profile?.[0] as unknown as (AppState['profile'] & { id?: string }) | undefined
  if (prof && (!s.profile || remoteWins(s.profile.updatedAt, prof.updatedAt))) {
    const { id: _id, ...rest } = prof
    void _id
    patch.profile = rest as AppState['profile']
  }
  for (const doc of res.changes.settings ?? []) {
    if (doc.id === 'personalization' && remoteWins(s.personalization.updatedAt, doc.updatedAt as string)) {
      const { id: _id, ...rest } = doc
      void _id
      patch.personalization = { ...s.personalization, ...(rest as Partial<AppState['personalization']>) }
    }
    if (doc.id === 'app' && remoteWins(s.settingsUpdatedAt, doc.updatedAt as string)) {
      const d = doc as unknown as AppSettings
      Object.assign(patch, { theme: d.theme, widgets: d.widgets, hydration: d.hydration, activeRoutineId: d.activeRoutineId, ...(d.units ? { units: d.units } : {}), settingsUpdatedAt: d.updatedAt })
    }
  }

  // Tombstones created before this push have been delivered.
  patch.tombstones = s.tombstones.filter((t) => ts(t.deletedAt) > ts(pushedAt))
  patch.sync = { ...s.sync, serverCursor: res.server_time, pushedUpTo: pushedAt, lastSuccessAt: new Date().toISOString(), status: 'idle', error: null }
  return patch
}
