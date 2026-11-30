// Backup file: everything you've logged, as JSON you can keep and restore later. Restoring merges into what's on
// the device (nothing is deleted); the newer copy of a record wins, as in sync. Progress photos are not included
// (they stay on the device; see services/photoStore.ts).

import { LIST_COLLECTIONS, type AppState, type ListCollection } from '@/store/useApp'
import { appSettingsOf } from './syncEngine'

export const BACKUP_APP = 'gymnetics'
export const BACKUP_FORMAT = 1

type Rec = { id: string; updatedAt?: string; demo?: boolean } & Record<string, unknown>

export interface Backup {
  app: typeof BACKUP_APP
  format: number
  exportedAt: string
  profile: AppState['profile']
  personalization: AppState['personalization']
  events: AppState['events']
  settings: ReturnType<typeof appSettingsOf>
  collections: Record<ListCollection, Rec[]>
}

/** The backup for the current state. Demo records are left out: they aren't yours. */
export function buildBackup(s: AppState, now = new Date()): Backup {
  const collections = Object.fromEntries(
    LIST_COLLECTIONS.map((c) => [c, (s[c] as unknown as Rec[]).filter((r) => !r.demo)]),
  ) as Record<ListCollection, Rec[]>
  return {
    app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(),
    profile: s.profile, personalization: s.personalization, events: s.events, settings: appSettingsOf(s), collections,
  }
}

/** Fields each record needs so the app can show it. Checked before anything is restored. */
const REQUIRED: Record<ListCollection, [string, 'string' | 'number' | 'array'][]> = {
  foodLogs: [['date', 'string'], ['foodId', 'string'], ['grams', 'number']],
  workouts: [['date', 'string'], ['exercises', 'array']],
  weights: [['date', 'string'], ['kg', 'number']],
  measurements: [['date', 'string']],
  waterLogs: [['date', 'string'], ['ml', 'number']],
  supplements: [['name', 'string']],
  supplementLogs: [['supplementId', 'string'], ['date', 'string']],
  recipes: [['name', 'string'], ['ingredients', 'array']],
  customRoutines: [['name', 'string'], ['days', 'array']],
  customFoods: [['name', 'string']],
  sleepLogs: [['date', 'string'], ['bedtime', 'string'], ['wakeTime', 'string']],
}

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const typeOk = (v: unknown, t: 'string' | 'number' | 'array') => (t === 'array' ? Array.isArray(v) : t === 'number' ? typeof v === 'number' && Number.isFinite(v) : typeof v === 'string')

/**
 * Read a backup file. Also accepts the older export layout (collections at the top level, no `app` field).
 * Throws BackupError with a plain message when the file can't be used; nothing is restored in that case.
 */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new BackupError("This file isn't a GYMnetics backup (it isn't valid JSON).") }
  if (!isObj(raw)) throw new BackupError("This file isn't a GYMnetics backup.")
  const legacy = raw.app === undefined && typeof raw.exportedAt === 'string'
  if (!legacy && raw.app !== BACKUP_APP) throw new BackupError("This file isn't a GYMnetics backup.")
  if (!legacy && (typeof raw.format !== 'number' || raw.format > BACKUP_FORMAT)) throw new BackupError('This backup was made by a newer version of GYMnetics. Update the app, then try again.')
  const source = legacy ? raw : raw.collections
  if (!isObj(source)) throw new BackupError('This backup is damaged: its records are missing.')

  const collections = {} as Record<ListCollection, Rec[]>
  for (const c of LIST_COLLECTIONS) {
    const list = source[c] ?? []
    if (!Array.isArray(list)) throw new BackupError(`This backup is damaged: "${c}" isn't a list.`)
    list.forEach((r, i) => {
      const ok = isObj(r) && typeof r.id === 'string' && r.id !== '' && REQUIRED[c].every(([k, t]) => typeOk(r[k], t))
      if (!ok) throw new BackupError(`This backup is damaged: record ${i + 1} in "${c}" is incomplete.`)
    })
    collections[c] = (list as Rec[]).filter((r) => !r.demo)
  }
  const profile = isObj(raw.profile) && typeof raw.profile.age === 'number' && typeof raw.profile.weightKg === 'number' ? (raw.profile as unknown as AppState['profile']) : null
  return {
    app: BACKUP_APP, format: legacy ? 0 : (raw.format as number), exportedAt: String(raw.exportedAt ?? ''),
    profile,
    personalization: isObj(raw.personalization) ? (raw.personalization as unknown as AppState['personalization']) : (undefined as unknown as AppState['personalization']),
    events: Array.isArray(raw.events) ? (raw.events as AppState['events']) : [],
    settings: isObj(raw.settings) ? (raw.settings as unknown as Backup['settings']) : (undefined as unknown as Backup['settings']),
    collections,
  }
}

export interface RestoreSummary {
  added: number
  updated: number
  unchanged: number
  profile: boolean
}

const ts = (v?: string | null) => (v ? Date.parse(v) : NaN)
/** Is the backup copy strictly newer than the device copy? Unknown times keep the device copy. */
const backupNewer = (local?: string, backup?: string) => !Number.isNaN(ts(backup)) && (Number.isNaN(ts(local)) || ts(backup) > ts(local))

/**
 * The state patch that merges a backup into the device. Records restored or replaced are stamped `now`, so the next
 * sync uploads them; tombstones for restored records are dropped so they aren't deleted again.
 */
export function mergeBackup(s: AppState, b: Backup, now = new Date()): { patch: Partial<AppState>; summary: RestoreSummary } {
  const stampNow = now.toISOString()
  const patch: Partial<AppState> = {}
  const summary: RestoreSummary = { added: 0, updated: 0, unchanged: 0, profile: false }
  const restored = new Set<string>()

  for (const c of LIST_COLLECTIONS) {
    const incoming = b.collections[c] ?? []
    if (!incoming.length) continue
    const byId = new Map((s[c] as unknown as Rec[]).map((r) => [r.id, r]))
    let changed = false
    for (const r of incoming) {
      const local = byId.get(r.id)
      if (!local) { byId.set(r.id, { ...r, updatedAt: stampNow }); summary.added++ }
      else if (backupNewer(local.updatedAt, r.updatedAt)) { byId.set(r.id, { ...r, updatedAt: stampNow }); summary.updated++ }
      else { summary.unchanged++; continue }
      restored.add(`${c}:${r.id}`)
      changed = true
    }
    if (!changed) continue
    let list = [...byId.values()]
    const byDate = (dir: 1 | -1) => (x: Rec, y: Rec) => dir * String(x.date).localeCompare(String(y.date))
    if (c === 'weights' || c === 'measurements' || c === 'sleepLogs') list = list.sort(byDate(1))
    if (c === 'foodLogs' || c === 'workouts') list = list.sort(byDate(-1))
    ;(patch as Record<string, unknown>)[c] = list
  }
  if (restored.size) patch.tombstones = s.tombstones.filter((t) => !restored.has(`${t.collection}:${t.id}`))

  if (b.profile && (!s.profile || backupNewer(s.profile.updatedAt, b.profile.updatedAt))) {
    patch.profile = { ...b.profile, updatedAt: stampNow }
    summary.profile = true
  }
  if (b.personalization && backupNewer(s.personalization.updatedAt, b.personalization.updatedAt)) {
    patch.personalization = { ...s.personalization, ...b.personalization, updatedAt: stampNow }
  }
  if (b.settings && backupNewer(s.settingsUpdatedAt, b.settings.updatedAt)) {
    Object.assign(patch, { theme: b.settings.theme, widgets: b.settings.widgets, hydration: b.settings.hydration, activeRoutineId: b.settings.activeRoutineId, ...(b.settings.units ? { units: b.settings.units } : {}), settingsUpdatedAt: stampNow })
  }
  // Learned behaviour is only restored while personalization is on.
  if (b.events.length && (patch.personalization ?? s.personalization).enabled) {
    const seen = new Set(s.events.map((e) => JSON.stringify(e)))
    const extra = b.events.filter((e) => !seen.has(JSON.stringify(e)))
    if (extra.length) patch.events = [...s.events, ...extra].sort((x, y) => String(x.at).localeCompare(String(y.at)))
  }
  return { patch, summary }
}

export function describeRestore(r: RestoreSummary): string {
  const parts = [`${r.added} record${r.added === 1 ? '' : 's'} added`, `${r.updated} updated`]
  if (r.unchanged) parts.push(`${r.unchanged} already up to date`)
  if (r.profile) parts.push('body profile restored')
  return `Backup restored: ${parts.join(', ')}.`
}
