import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BodyProfile } from '@/domain/types'
import type { Food, NutrientValues } from '@/domain/nutrients'
import type { WorkoutSession } from '@/domain/workout'
import type { BehaviorEvent, FeedbackKind, PersonalizationProfile } from '@/domain/personalization'
import { defaultProfile } from '@/domain/personalization'
import type { RoutineTemplate } from '@/data/exercises'
import type { HydrationInputs } from '@/domain/hydration'
import { DEFAULT_UNITS, type Units } from '@/domain/units'
import { uid, todayISO } from '@/lib/utils'
import type { SleepEntry } from '@/domain/sleep'
import { photoStore } from '@/services/photoStore'

/**
 * Client store — the offline-first local copy of the user's data.
 *
 * Every write stamps `updatedAt`; every delete leaves a tombstone. When the user is signed in, the
 * sync engine (services/syncEngine.ts) pushes those changes to the FastAPI backend and merges the
 * server's changes back, so the app keeps working offline and on the future Android build.
 */

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface FoodLog {
  id: string
  date: string
  at: string
  meal: Meal
  foodId: string
  foodName: string
  servingLabel: string
  grams: number
  /** Nutrient snapshot at log time — later edits to the food record don't rewrite history. */
  nutrients: NutrientValues
  sourceLabel: string
  viaScanner?: boolean
  demo?: boolean
  updatedAt?: string
}

export interface Recipe {
  id: string
  name: string
  servings: number
  ingredients: { foodId: string; grams: number }[]
  updatedAt?: string
}

export interface Supplement {
  id: string
  presetId: string
  name: string
  brand: string
  servingLabel: string
  perServing: NutrientValues
  servingsPerDay: number
  time: string
  active: boolean
  updatedAt?: string
}

export interface SupplementLog {
  id: string
  supplementId: string
  date: string
  at: string
  servings: number
  nutrients: NutrientValues
  demo?: boolean
  updatedAt?: string
}

export interface WaterLog { id: string; date: string; at: string; ml: number; demo?: boolean; updatedAt?: string }
export interface WeightLog { id: string; date: string; kg: number; demo?: boolean; updatedAt?: string }
export interface SleepLog extends SleepEntry { id: string; note?: string; demo?: boolean; updatedAt?: string }
export interface MeasurementLog {
  id: string
  date: string
  waist?: number | null
  chest?: number | null
  arms?: number | null
  thighs?: number | null
  bodyFatPct?: number | null
  demo?: boolean
  updatedAt?: string
}

export type WidgetId = 'calories' | 'macros' | 'workout' | 'hydration' | 'weight' | 'recommendations' | 'habits'
export const ALL_WIDGETS: WidgetId[] = ['calories', 'macros', 'workout', 'recommendations', 'hydration', 'weight', 'habits']

/** Workouts and food logs are kept newest first (the sync merge sorts the same way); screens rely on it. */
const newestFirst = <T extends { date: string }>(xs: T[]): T[] => [...xs].sort((a, b) => b.date.localeCompare(a.date))

/** Array collections that sync record-by-record. Keys match the server's collection names. */
export const LIST_COLLECTIONS = ['foodLogs', 'workouts', 'weights', 'measurements', 'waterLogs', 'supplements', 'supplementLogs', 'recipes', 'customRoutines', 'customFoods', 'sleepLogs'] as const
export type ListCollection = (typeof LIST_COLLECTIONS)[number]

export interface Tombstone { collection: ListCollection; id: string; deletedAt: string }

export interface AuthState { token: string; userId: string; email: string | null; displayName: string }
export interface SyncState {
  /** server_time from the last successful sync (pull cursor). */
  serverCursor: string | null
  /** Client time when the last successful push was collected (push cursor). */
  pushedUpTo: string | null
  lastSuccessAt: string | null
  status: 'idle' | 'syncing' | 'error' | 'offline'
  error: string | null
}

export interface AppSettings {
  theme: 'dark' | 'light'
  widgets: { order: WidgetId[]; hidden: WidgetId[] }
  hydration: Omit<HydrationInputs, 'weightKg'>
  activeRoutineId: string
  /** Display units (kg/lb, cm/in). Data is always stored in kg and cm. Optional for settings synced before 0.13. */
  units?: Units
  updatedAt: string
}

export interface AppState {
  profile: BodyProfile | null
  foodLogs: FoodLog[]
  customFoods: Food[]
  /** Reminder notifications on this device (opt-in, not synced: permission is per device). */
  notificationsEnabled: boolean
  /**
   * The AI provider ("google" or "anthropic") the user agreed, on this device, to send their logged data to for
   * assistant answers. Consent covers that provider only: if the server switches, the user is asked again. Not synced.
   */
  assistantConsent: string | null
  /** The AI provider the user agreed, on this device, to send meal photos to for recognition. Not synced. */
  scanConsent: string | null
  /** Optional features the server offers, as last seen (AI needs a key on the server). Not synced. */
  serverFeatures: { assistant: boolean; foodPhotos: boolean; aiProvider: string | null }
  recipes: Recipe[]
  workouts: WorkoutSession[]
  customRoutines: RoutineTemplate[]
  activeRoutineId: string
  supplements: Supplement[]
  supplementLogs: SupplementLog[]
  waterLogs: WaterLog[]
  sleepLogs: SleepLog[]
  /** Display units. Synced with the other app settings. */
  units: Units
  hydration: Omit<HydrationInputs, 'weightKg'>
  weights: WeightLog[]
  measurements: MeasurementLog[]
  personalization: PersonalizationProfile
  events: BehaviorEvent[]
  theme: 'dark' | 'light'
  widgets: { order: WidgetId[]; hidden: WidgetId[] }
  settingsUpdatedAt: string
  tombstones: Tombstone[]
  auth: AuthState | null
  sync: SyncState

  setProfile: (p: BodyProfile) => void
  logFood: (l: Omit<FoodLog, 'id' | 'at' | 'date'> & { date?: string }) => void
  removeFoodLog: (id: string) => void
  addCustomFood: (f: Food) => void
  setNotificationsEnabled: (on: boolean) => void
  setAssistantConsent: (vendor: string | null) => void
  setScanConsent: (vendor: string | null) => void
  setServerFeatures: (f: AppState['serverFeatures']) => void
  /** Keep a database food in My foods (so recipes, favorites and other devices can use it). Updates an older copy. */
  rememberFood: (f: Food) => void
  saveRecipe: (r: Recipe) => void
  deleteRecipe: (id: string) => void
  saveWorkout: (w: WorkoutSession) => void
  deleteWorkout: (id: string) => void
  saveRoutine: (r: RoutineTemplate) => void
  setActiveRoutine: (id: string) => void
  addSupplement: (s: Omit<Supplement, 'id'>) => void
  updateSupplement: (id: string, patch: Partial<Supplement>) => void
  logSupplement: (supplementId: string, servings?: number) => void
  removeSupplementLog: (id: string) => void
  logWater: (ml: number) => void
  removeWaterLog: (id: string) => void
  setHydration: (h: Partial<AppState['hydration']>) => void
  setUnits: (u: Partial<Units>) => void
  logWeight: (kg: number, date?: string) => void
  /** One entry per wake date; logging the same date again updates it. */
  logSleep: (e: Omit<SleepLog, 'id'>) => void
  removeSleepLog: (id: string) => void
  logMeasurement: (m: Omit<MeasurementLog, 'id'>) => void
  setPersonalization: (patch: Partial<PersonalizationProfile>) => void
  resetLearned: () => void
  giveFeedback: (itemId: string, feedback: FeedbackKind) => void
  setTheme: (t: 'dark' | 'light') => void
  setWidgets: (w: AppState['widgets']) => void
  loadDemo: (data: Partial<AppState>) => void
  clearDemo: () => void
  resetAll: () => void
  setAuth: (a: AuthState | null) => void
  setSync: (patch: Partial<SyncState>) => void
  /** Merge a partial state produced by the sync engine (no re-stamping). */
  applySynced: (patch: Partial<AppState>) => void
}

const EPOCH = new Date(0).toISOString()
const initialSync: SyncState = { serverCursor: null, pushedUpTo: null, lastSuccessAt: null, status: 'idle', error: null }

const initial = {
  profile: null,
  foodLogs: [],
  customFoods: [],
  notificationsEnabled: false,
  assistantConsent: null,
  scanConsent: null,
  serverFeatures: { assistant: false, foodPhotos: false, aiProvider: null },
  recipes: [],
  workouts: [],
  customRoutines: [],
  activeRoutineId: 'ppl',
  supplements: [],
  supplementLogs: [],
  waterLogs: [],
  sleepLogs: [],
  units: DEFAULT_UNITS,
  hydration: { exerciseMinutes: 60, sweatRate: 'average' as const, climate: 'hot_humid' as const, fluidRestricted: false, restrictionMl: null },
  weights: [],
  measurements: [],
  personalization: defaultProfile(),
  events: [],
  theme: 'dark' as const,
  widgets: { order: ALL_WIDGETS, hidden: [] },
  settingsUpdatedAt: EPOCH,
  tombstones: [],
  auth: null,
  sync: initialSync,
}

const now = () => new Date().toISOString()
const stamp = <T extends object>(r: T): T & { updatedAt: string } => ({ ...r, updatedAt: now() })
const tomb = (collection: ListCollection, id: string): Tombstone => ({ collection, id, deletedAt: now() })

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,

      setProfile: (p) => set({ profile: stamp(p) }),

      logFood: ({ date, ...l }) => {
        const at = now()
        const entry: FoodLog = { ...l, id: uid(), at, date: date ?? todayISO(), updatedAt: at }
        set((s) => ({
          foodLogs: [entry, ...s.foodLogs],
          // Behaviour events are only collected while personalization is enabled.
          events: s.personalization.enabled ? [...s.events, { type: 'food_logged', foodId: l.foodId, meal: l.meal, at }] : s.events,
        }))
      },
      removeFoodLog: (id) => set((s) => ({ foodLogs: s.foodLogs.filter((f) => f.id !== id), tombstones: [...s.tombstones, tomb('foodLogs', id)] })),
      addCustomFood: (f) => set((s) => ({ customFoods: [...s.customFoods, stamp(f)] })),
      setNotificationsEnabled: (on) => set({ notificationsEnabled: on }),
      setAssistantConsent: (vendor) => set({ assistantConsent: vendor }),
      setScanConsent: (vendor) => set({ scanConsent: vendor }),
      setServerFeatures: (f) => set((s) => {
        const o = s.serverFeatures
        return o.assistant === f.assistant && o.foodPhotos === f.foodPhotos && o.aiProvider === f.aiProvider ? s : { serverFeatures: f }
      }),
      rememberFood: (f) => set((s) => ({ customFoods: [...s.customFoods.filter((x) => x.id !== f.id), stamp(f)] })),
      saveRecipe: (r) => set((s) => ({ recipes: [...s.recipes.filter((x) => x.id !== r.id), stamp(r)] })),
      deleteRecipe: (id) => set((s) => ({ recipes: s.recipes.filter((r) => r.id !== id), tombstones: [...s.tombstones, tomb('recipes', id)] })),

      saveWorkout: (w) =>
        set((s) => ({
          workouts: newestFirst([stamp(w), ...s.workouts.filter((x) => x.id !== w.id)]),
          events: s.personalization.enabled ? [...s.events, { type: 'workout_completed', mode: w.mode, at: w.date, durationMin: w.durationMin }] : s.events,
        })),
      deleteWorkout: (id) => set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id), tombstones: [...s.tombstones, tomb('workouts', id)] })),
      saveRoutine: (r) => set((s) => ({ customRoutines: [...s.customRoutines.filter((x) => x.id !== r.id), stamp(r)] })),
      setActiveRoutine: (id) => set({ activeRoutineId: id, settingsUpdatedAt: now() }),

      addSupplement: (sup) => set((s) => ({ supplements: [...s.supplements, stamp({ ...sup, id: uid() })] })),
      updateSupplement: (id, patch) => set((s) => ({ supplements: s.supplements.map((x) => (x.id === id ? stamp({ ...x, ...patch }) : x)) })),
      logSupplement: (supplementId, servings = 1) => {
        const sup = get().supplements.find((s) => s.id === supplementId)
        if (!sup) return
        const nutrients: NutrientValues = {}
        for (const [k, v] of Object.entries(sup.perServing)) nutrients[k as keyof NutrientValues] = v == null ? null : v * servings
        set((s) => ({ supplementLogs: [stamp({ id: uid(), supplementId, date: todayISO(), at: now(), servings, nutrients }), ...s.supplementLogs] }))
      },
      removeSupplementLog: (id) => set((s) => ({ supplementLogs: s.supplementLogs.filter((l) => l.id !== id), tombstones: [...s.tombstones, tomb('supplementLogs', id)] })),

      logWater: (ml) =>
        set((s) => ({
          waterLogs: [stamp({ id: uid(), date: todayISO(), at: now(), ml }), ...s.waterLogs],
          events: s.personalization.enabled ? [...s.events, { type: 'water_logged', ml, at: now() }] : s.events,
        })),
      removeWaterLog: (id) => set((s) => ({ waterLogs: s.waterLogs.filter((w) => w.id !== id), tombstones: [...s.tombstones, tomb('waterLogs', id)] })),
      setHydration: (h) => set((s) => ({ hydration: { ...s.hydration, ...h }, settingsUpdatedAt: now() })),
      setUnits: (u) => set((s) => ({ units: { ...s.units, ...u }, settingsUpdatedAt: now() })),

      logSleep: (e) =>
        set((s) => {
          const existing = s.sleepLogs.find((x) => x.date === e.date)
          const entry = stamp({ ...e, id: existing?.id ?? uid() })
          return { sleepLogs: [entry, ...s.sleepLogs.filter((x) => x.date !== e.date)].sort((a, b) => b.date.localeCompare(a.date)) }
        }),
      removeSleepLog: (id) => set((s) => ({ sleepLogs: s.sleepLogs.filter((x) => x.id !== id), tombstones: [...s.tombstones, tomb('sleepLogs', id)] })),
      logWeight: (kg, date) =>
        set((s) => {
          const d = date ?? todayISO()
          const existing = s.weights.find((w) => w.date === d && !w.demo)
          // One weigh-in per day: update today's record in place (same id) so devices converge.
          const rec = stamp({ id: existing?.id ?? uid(), date: d, kg })
          return { weights: [...s.weights.filter((w) => w !== existing), rec].sort((a, b) => a.date.localeCompare(b.date)) }
        }),
      logMeasurement: (m) => set((s) => ({ measurements: [...s.measurements, stamp({ ...m, id: uid() })].sort((a, b) => a.date.localeCompare(b.date)) })),

      setPersonalization: (patch) => set((s) => ({ personalization: { ...s.personalization, ...patch, updatedAt: now() } })),
      resetLearned: () =>
        set((s) => ({
          events: [],
          personalization: { ...s.personalization, confirmedFoods: [], dismissedSuggestions: [], updatedAt: now() },
        })),
      giveFeedback: (itemId, feedback) =>
        set((s) => {
          if (!s.personalization.enabled) return {}
          const p = s.personalization
          return {
            events: [...s.events, { type: 'recommendation_feedback', itemId, feedback, at: now() }],
            personalization:
              feedback === 'favorite' && !p.favoriteFoods.includes(itemId)
                ? { ...p, favoriteFoods: [...p.favoriteFoods, itemId], updatedAt: now() }
                : p,
          }
        }),

      setTheme: (t) => set({ theme: t, settingsUpdatedAt: now() }),
      setWidgets: (w) => set({ widgets: w, settingsUpdatedAt: now() }),

      loadDemo: (data) =>
        set((s) => ({
          foodLogs: newestFirst([...(data.foodLogs ?? []), ...s.foodLogs.filter((x) => !x.demo)]),
          workouts: newestFirst([...(data.workouts ?? []), ...s.workouts.filter((x) => !x.demo)]),
          waterLogs: [...(data.waterLogs ?? []), ...s.waterLogs.filter((x) => !x.demo)],
          weights: [...(data.weights ?? []), ...s.weights.filter((x) => !x.demo)].sort((a, b) => a.date.localeCompare(b.date)),
          measurements: [...(data.measurements ?? []), ...s.measurements.filter((x) => !x.demo)].sort((a, b) => a.date.localeCompare(b.date)),
        })),
      // Demo records never sync, so removing them needs no tombstones.
      clearDemo: () =>
        set((s) => ({
          foodLogs: s.foodLogs.filter((x) => !x.demo),
          workouts: s.workouts.filter((x) => !x.demo),
          waterLogs: s.waterLogs.filter((x) => !x.demo),
          weights: s.weights.filter((x) => !x.demo),
          measurements: s.measurements.filter((x) => !x.demo),
          supplementLogs: s.supplementLogs.filter((x) => !x.demo),
        })),
      resetAll: () => {
        // Progress photos live outside this store (IndexedDB, device only); clearing the device clears them too.
        void photoStore.clear().catch(() => {})
        set({ ...initial, personalization: defaultProfile(), theme: get().theme, sync: initialSync })
      },

      setAuth: (a) => set(a ? { auth: a } : { auth: null, sync: initialSync }),
      setSync: (patch) => set((s) => ({ sync: { ...s.sync, ...patch } })),
      applySynced: (patch) => set(patch),
    }),
    {
      name: 'gymnetics:v1',
      version: 2,
      // v1 → v2: add sync bookkeeping; existing records count as changed so the first sync uploads them.
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Record<string, unknown>
        if (version < 2) return { ...s, settingsUpdatedAt: now(), tombstones: [], auth: null, sync: initialSync }
        return s
      },
      partialize: (s) => ({ ...s, sync: { ...s.sync, status: 'idle' as const } }),
    },
  ),
)
