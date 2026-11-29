import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BodyProfile } from '@/domain/types'
import type { Food, NutrientValues } from '@/domain/nutrients'
import type { WorkoutSession } from '@/domain/workout'
import type { BehaviorEvent, FeedbackKind, PersonalizationProfile } from '@/domain/personalization'
import { defaultProfile } from '@/domain/personalization'
import type { RoutineTemplate } from '@/data/exercises'
import type { HydrationInputs } from '@/domain/hydration'
import { uid, todayISO } from '@/lib/utils'

/**
 * Client-side store (MVP persistence layer).
 * Data lives in localStorage on this device. The shapes mirror the backend schemas so the
 * repository can be swapped for the FastAPI client in Milestone 2 without changing screens.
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
}

export interface Recipe {
  id: string
  name: string
  servings: number
  ingredients: { foodId: string; grams: number }[]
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
}

export interface SupplementLog {
  id: string
  supplementId: string
  date: string
  at: string
  servings: number
  nutrients: NutrientValues
  demo?: boolean
}

export interface WaterLog { id: string; date: string; at: string; ml: number; demo?: boolean }
export interface WeightLog { id: string; date: string; kg: number; demo?: boolean }
export interface MeasurementLog {
  id: string
  date: string
  waist?: number | null
  chest?: number | null
  arms?: number | null
  thighs?: number | null
  bodyFatPct?: number | null
  demo?: boolean
}

export type WidgetId = 'calories' | 'macros' | 'workout' | 'hydration' | 'weight' | 'recommendations' | 'habits'
export const ALL_WIDGETS: WidgetId[] = ['calories', 'macros', 'workout', 'recommendations', 'hydration', 'weight', 'habits']

export interface AppState {
  profile: BodyProfile | null
  foodLogs: FoodLog[]
  customFoods: Food[]
  recipes: Recipe[]
  workouts: WorkoutSession[]
  customRoutines: RoutineTemplate[]
  activeRoutineId: string
  supplements: Supplement[]
  supplementLogs: SupplementLog[]
  waterLogs: WaterLog[]
  hydration: Omit<HydrationInputs, 'weightKg'>
  weights: WeightLog[]
  measurements: MeasurementLog[]
  personalization: PersonalizationProfile
  events: BehaviorEvent[]
  theme: 'dark' | 'light'
  widgets: { order: WidgetId[]; hidden: WidgetId[] }

  setProfile: (p: BodyProfile) => void
  logFood: (l: Omit<FoodLog, 'id' | 'at' | 'date'> & { date?: string }) => void
  removeFoodLog: (id: string) => void
  addCustomFood: (f: Food) => void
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
  logWeight: (kg: number, date?: string) => void
  logMeasurement: (m: Omit<MeasurementLog, 'id'>) => void
  setPersonalization: (patch: Partial<PersonalizationProfile>) => void
  resetLearned: () => void
  giveFeedback: (itemId: string, feedback: FeedbackKind) => void
  setTheme: (t: 'dark' | 'light') => void
  setWidgets: (w: AppState['widgets']) => void
  loadDemo: (data: Partial<AppState>) => void
  clearDemo: () => void
  resetAll: () => void
}

const initial = {
  profile: null,
  foodLogs: [],
  customFoods: [],
  recipes: [],
  workouts: [],
  customRoutines: [],
  activeRoutineId: 'ppl',
  supplements: [],
  supplementLogs: [],
  waterLogs: [],
  hydration: { exerciseMinutes: 60, sweatRate: 'average' as const, climate: 'hot_humid' as const, fluidRestricted: false, restrictionMl: null },
  weights: [],
  measurements: [],
  personalization: defaultProfile(),
  events: [],
  theme: 'dark' as const,
  widgets: { order: ALL_WIDGETS, hidden: [] },
}

const now = () => new Date().toISOString()

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,

      setProfile: (p) => set({ profile: p }),

      logFood: ({ date, ...l }) => {
        const at = now()
        const entry: FoodLog = { ...l, id: uid(), at, date: date ?? todayISO() }
        set((s) => ({
          foodLogs: [entry, ...s.foodLogs],
          // Behaviour events are only collected while personalization is enabled.
          events: s.personalization.enabled
            ? [...s.events, { type: 'food_logged', foodId: l.foodId, meal: l.meal, at }]
            : s.events,
        }))
      },
      removeFoodLog: (id) => set((s) => ({ foodLogs: s.foodLogs.filter((f) => f.id !== id) })),
      addCustomFood: (f) => set((s) => ({ customFoods: [...s.customFoods, f] })),
      saveRecipe: (r) => set((s) => ({ recipes: [...s.recipes.filter((x) => x.id !== r.id), r] })),
      deleteRecipe: (id) => set((s) => ({ recipes: s.recipes.filter((r) => r.id !== id) })),

      saveWorkout: (w) =>
        set((s) => ({
          workouts: [w, ...s.workouts.filter((x) => x.id !== w.id)],
          events: s.personalization.enabled ? [...s.events, { type: 'workout_completed', mode: w.mode, at: w.date }] : s.events,
        })),
      deleteWorkout: (id) => set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) })),
      saveRoutine: (r) => set((s) => ({ customRoutines: [...s.customRoutines.filter((x) => x.id !== r.id), r] })),
      setActiveRoutine: (id) => set({ activeRoutineId: id }),

      addSupplement: (sup) => set((s) => ({ supplements: [...s.supplements, { ...sup, id: uid() }] })),
      updateSupplement: (id, patch) => set((s) => ({ supplements: s.supplements.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      logSupplement: (supplementId, servings = 1) => {
        const sup = get().supplements.find((s) => s.id === supplementId)
        if (!sup) return
        const nutrients: NutrientValues = {}
        for (const [k, v] of Object.entries(sup.perServing)) nutrients[k as keyof NutrientValues] = v == null ? null : v * servings
        set((s) => ({ supplementLogs: [{ id: uid(), supplementId, date: todayISO(), at: now(), servings, nutrients }, ...s.supplementLogs] }))
      },
      removeSupplementLog: (id) => set((s) => ({ supplementLogs: s.supplementLogs.filter((l) => l.id !== id) })),

      logWater: (ml) =>
        set((s) => ({
          waterLogs: [{ id: uid(), date: todayISO(), at: now(), ml }, ...s.waterLogs],
          events: s.personalization.enabled ? [...s.events, { type: 'water_logged', ml, at: now() }] : s.events,
        })),
      removeWaterLog: (id) => set((s) => ({ waterLogs: s.waterLogs.filter((w) => w.id !== id) })),
      setHydration: (h) => set((s) => ({ hydration: { ...s.hydration, ...h } })),

      logWeight: (kg, date) =>
        set((s) => {
          const d = date ?? todayISO()
          return { weights: [...s.weights.filter((w) => w.date !== d), { id: uid(), date: d, kg }].sort((a, b) => a.date.localeCompare(b.date)) }
        }),
      logMeasurement: (m) => set((s) => ({ measurements: [...s.measurements, { ...m, id: uid() }].sort((a, b) => a.date.localeCompare(b.date)) })),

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

      setTheme: (t) => set({ theme: t }),
      setWidgets: (w) => set({ widgets: w }),

      loadDemo: (data) =>
        set((s) => ({
          foodLogs: [...(data.foodLogs ?? []), ...s.foodLogs.filter((x) => !x.demo)],
          workouts: [...(data.workouts ?? []), ...s.workouts.filter((x) => !x.demo)],
          waterLogs: [...(data.waterLogs ?? []), ...s.waterLogs.filter((x) => !x.demo)],
          weights: [...(data.weights ?? []), ...s.weights.filter((x) => !x.demo)].sort((a, b) => a.date.localeCompare(b.date)),
          measurements: [...(data.measurements ?? []), ...s.measurements.filter((x) => !x.demo)].sort((a, b) => a.date.localeCompare(b.date)),
        })),
      clearDemo: () =>
        set((s) => ({
          foodLogs: s.foodLogs.filter((x) => !x.demo),
          workouts: s.workouts.filter((x) => !x.demo),
          waterLogs: s.waterLogs.filter((x) => !x.demo),
          weights: s.weights.filter((x) => !x.demo),
          measurements: s.measurements.filter((x) => !x.demo),
          supplementLogs: s.supplementLogs.filter((x) => !x.demo),
        })),
      resetAll: () => set({ ...initial, personalization: defaultProfile(), theme: get().theme }),
    }),
    { name: 'gymnetics:v1', version: 1 },
  ),
)
