import type { Food, NutrientValues } from './nutrients'
import { scaleNutrients, TAG_ALLERGENS_NOT_PROVIDED, TAG_DIET_UNKNOWN } from './nutrients'
import type { TrainingMode } from './workout'
import { schedulePattern } from './training'

/**
 * Adaptive Personalization Engine — initial, rule-based stage.
 *
 * Pipeline: interaction → event → pattern analysis → preference detection → confidence →
 * user confirmation → profile update → recommendations → feedback.
 *
 * Rules that must always hold (covered by tests):
 *  - Allergies and dietary restrictions are hard filters and always apply, even with personalization off.
 *  - Explicit preferences outrank anything inferred.
 *  - Allergies are never inferred from avoidance.
 *  - Disabling personalization stops preference-based adaptation.
 *  - The engine never modifies nutrition targets; it only reads them.
 */

export type PreferenceStatus = 'explicit' | 'confirmed' | 'inferred' | 'observation'
export type Confidence = 'low' | 'medium' | 'high'
export type FeedbackKind =
  | 'helpful'
  | 'not_helpful'
  | 'more_like_this'
  | 'fewer_like_this'
  | 'favorite'
  | 'not_interested'

export interface PersonalizationProfile {
  enabled: boolean
  favoriteFoods: string[]
  dislikedFoods: string[]
  allergies: string[]
  restrictions: string[] // vegetarian | vegan | pescatarian | no_pork
  budget: 'low' | 'medium' | 'high'
  cuisines: string[]
  availableIngredients: string[]
  trainingStyles: TrainingMode[]
  workoutDays: number[] // 0 = Sunday
  workoutTime: string // HH:MM
  mealTimes: { breakfast: string; lunch: string; dinner: string }
  reminders: { meals: boolean; water: boolean; supplements: boolean; workouts: boolean; frequency: 'low' | 'normal' | 'high' }
  units: 'metric' | 'imperial'
  /** Learned items the user confirmed (food ids). */
  confirmedFoods: string[]
  /** Suggestion ids the user dismissed; don't ask again. */
  dismissedSuggestions: string[]
  updatedAt: string
}

export function defaultProfile(): PersonalizationProfile {
  return {
    enabled: true,
    favoriteFoods: [],
    dislikedFoods: [],
    allergies: [],
    restrictions: [],
    budget: 'medium',
    cuisines: ['filipino'],
    availableIngredients: [],
    trainingStyles: ['hypertrophy'],
    workoutDays: [1, 3, 5],
    workoutTime: '18:00',
    mealTimes: { breakfast: '07:00', lunch: '12:00', dinner: '19:00' },
    reminders: { meals: true, water: true, supplements: true, workouts: true, frequency: 'normal' },
    units: 'metric',
    confirmedFoods: [],
    dismissedSuggestions: [],
    updatedAt: new Date(0).toISOString(),
  }
}

export type BehaviorEvent =
  | { type: 'food_logged'; foodId: string; meal: string; at: string }
  | { type: 'recommendation_feedback'; itemId: string; feedback: FeedbackKind; at: string }
  | { type: 'workout_completed'; mode: TrainingMode; at: string; durationMin?: number }
  | { type: 'water_logged'; ml: number; at: string }

export const CONFIDENCE_THRESHOLDS = { medium: 3, high: 6 } as const

export function confidenceFor(count: number): Confidence {
  if (count >= CONFIDENCE_THRESHOLDS.high) return 'high'
  if (count >= CONFIDENCE_THRESHOLDS.medium) return 'medium'
  return 'low'
}

export interface LearnedFood {
  foodId: string
  count: number
  confidence: Confidence
  status: PreferenceStatus
}

/** Frequency of logged foods → learned patterns with confidence and confirmation status. */
export function learnedFoods(events: BehaviorEvent[], profile: PersonalizationProfile): LearnedFood[] {
  const counts = new Map<string, number>()
  for (const e of events) if (e.type === 'food_logged') counts.set(e.foodId, (counts.get(e.foodId) ?? 0) + 1)
  return [...counts.entries()]
    .map(([foodId, count]) => {
      const status: PreferenceStatus = profile.favoriteFoods.includes(foodId)
        ? 'explicit'
        : profile.confirmedFoods.includes(foodId)
          ? 'confirmed'
          : count >= CONFIDENCE_THRESHOLDS.medium
            ? 'inferred'
            : 'observation'
      return { foodId, count, confidence: confidenceFor(count), status }
    })
    .sort((a, b) => b.count - a.count)
}

export interface PreferenceSuggestion {
  id: string
  kind: 'save_favorite' | 'adjust_meal_reminder' | 'adjust_workout_schedule'
  message: string
  confidence: Confidence
  payload: { foodId?: string; meal?: 'breakfast' | 'lunch' | 'dinner'; time?: string; days?: number[] }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`

/** Median local time-of-day for each meal, from at least `minSamples` logs. */
export function mealTimePatterns(events: BehaviorEvent[], minSamples = 5): Partial<Record<'breakfast' | 'lunch' | 'dinner', { time: string; samples: number }>> {
  const byMeal: Record<string, number[]> = {}
  for (const e of events) {
    if (e.type !== 'food_logged') continue
    const d = new Date(e.at)
    ;(byMeal[e.meal] ??= []).push(d.getHours() * 60 + d.getMinutes())
  }
  const out: Partial<Record<'breakfast' | 'lunch' | 'dinner', { time: string; samples: number }>> = {}
  for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
    const xs = (byMeal[meal] ?? []).sort((a, b) => a - b)
    if (xs.length < minSamples) continue
    const mid = xs[Math.floor(xs.length / 2)]
    out[meal] = { time: toHHMM(Math.round(mid / 15) * 15), samples: xs.length }
  }
  return out
}

/**
 * Suggestions to confirm with the user. Never applied automatically.
 * High-confidence frequent foods → "save as favorite?". Meal-time drift ≥ 45 min → "move reminder?".
 */
export function preferenceSuggestions(events: BehaviorEvent[], profile: PersonalizationProfile, now = new Date()): PreferenceSuggestion[] {
  if (!profile.enabled) return []
  const out: PreferenceSuggestion[] = []
  for (const lf of learnedFoods(events, profile)) {
    if (lf.confidence !== 'high' || lf.status !== 'inferred') continue
    if (profile.dislikedFoods.includes(lf.foodId)) continue
    const id = `fav:${lf.foodId}`
    if (profile.dismissedSuggestions.includes(id)) continue
    out.push({ id, kind: 'save_favorite', confidence: 'high', payload: { foodId: lf.foodId }, message: `You've logged this ${lf.count} times. Save it as a favorite?` })
  }
  const patterns = mealTimePatterns(events)
  for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
    const p = patterns[meal]
    if (!p) continue
    const diff = Math.abs(toMinutes(p.time) - toMinutes(profile.mealTimes[meal]))
    const id = `meal:${meal}:${p.time}`
    if (diff >= 45 && !profile.dismissedSuggestions.includes(id)) {
      out.push({
        id, kind: 'adjust_meal_reminder', confidence: confidenceFor(p.samples), payload: { meal, time: p.time },
        message: `You usually log ${meal} around ${p.time}, but your reminder is set for ${profile.mealTimes[meal]}. Move the reminder?`,
      })
    }
  }
  // Workout schedule: the days and start time the user actually trains, from the last 6 weeks.
  const sched = schedulePattern(events.flatMap((e) => (e.type === 'workout_completed' ? [{ at: e.at, durationMin: e.durationMin }] : [])), now)
  if (sched) {
    const sameDays = sched.days.join(',') === [...profile.workoutDays].sort((a, b) => a - b).join(',')
    const timeDiff = Math.abs(toMinutes(sched.startTime) - toMinutes(profile.workoutTime))
    const id = `sched:${sched.days.join('')}:${sched.startTime}`
    if ((!sameDays || timeDiff >= 60) && !profile.dismissedSuggestions.includes(id)) {
      const names = sched.days.map((d) => DAY_NAMES[d]).join(', ')
      out.push({
        id, kind: 'adjust_workout_schedule', confidence: confidenceFor(sched.sessions), payload: { days: sched.days, time: sched.startTime },
        message: `You've been training on ${names} around ${sched.startTime}. Update your workout days and reminder to match?`,
      })
    }
  }
  return out
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Net feedback score per item. Ignored entirely when personalization is disabled. */
export function feedbackScores(events: BehaviorEvent[]): Map<string, number> {
  const weights: Record<FeedbackKind, number> = {
    helpful: 1, more_like_this: 2, favorite: 2, not_helpful: -1, fewer_like_this: -2, not_interested: -4,
  }
  const m = new Map<string, number>()
  for (const e of events) if (e.type === 'recommendation_feedback') m.set(e.itemId, (m.get(e.itemId) ?? 0) + weights[e.feedback])
  return m
}

const RESTRICTION_EXCLUDES: Record<string, (f: Food) => boolean> = {
  vegetarian: (f) => f.tags.includes('meat') || f.tags.includes('fish'),
  vegan: (f) => f.tags.includes('meat') || f.tags.includes('fish') || f.tags.includes('animal_product'),
  pescatarian: (f) => f.tags.includes('meat'),
  no_pork: (f) => f.tags.includes('contains_pork'),
}

/** Safety filter: explicit allergies and restrictions. Applies regardless of personalization state. */
export function isSafeFor(food: Food, profile: Pick<PersonalizationProfile, 'allergies' | 'restrictions'>): boolean {
  if (food.allergens.some((a) => profile.allergies.includes(a))) return false
  // A record that doesn't say what it contains can't be shown as safe to someone with an allergy or a diet rule.
  if (profile.allergies.length > 0 && food.tags.includes(TAG_ALLERGENS_NOT_PROVIDED)) return false
  if (profile.restrictions.length > 0 && food.tags.includes(TAG_DIET_UNKNOWN)) return false
  for (const r of profile.restrictions) if (RESTRICTION_EXCLUDES[r]?.(food)) return false
  return true
}

export interface Remaining {
  kcal: number
  protein: number
  fiber: number
}

export interface FoodRecommendation {
  food: Food
  servingLabel: string
  grams: number
  nutrients: NutrientValues
  score: number
  reasons: string[]
  personalized: boolean
}

export function recommendFoods(args: {
  foods: Food[]
  remaining: Readonly<Remaining>
  profile: Readonly<PersonalizationProfile>
  events: readonly BehaviorEvent[]
  limit?: number
}): FoodRecommendation[] {
  const { foods, remaining, profile, events, limit = 5 } = args
  const personalize = profile.enabled
  const learned = personalize ? learnedFoods([...events], profile) : []
  const freq = new Map(learned.map((l) => [l.foodId, l]))
  const fb = personalize ? feedbackScores([...events]) : new Map<string, number>()

  const candidates: FoodRecommendation[] = []
  for (const food of foods) {
    if (!isSafeFor(food, profile)) continue
    if (personalize && profile.dislikedFoods.includes(food.id)) continue
    if (personalize && (fb.get(food.id) ?? 0) <= -4) continue // "not interested"

    // Pick the largest serving that fits the remaining calories, else the smallest.
    const servings = [...food.servings].sort((a, b) => a.grams - b.grams)
    const kcalOf = (g: number) => ((food.per100g.kcal ?? 0) * g) / 100
    const fitting = servings.filter((s) => kcalOf(s.grams) <= Math.max(remaining.kcal, 0))
    const serving = fitting.length ? fitting[fitting.length - 1] : servings[0]
    const n = scaleNutrients(food.per100g, serving.grams)

    const reasons: string[] = []
    let score = 0
    if (remaining.protein > 10 && n.protein != null) {
      const s = Math.min(n.protein / remaining.protein, 1) * 3
      score += s
      if (n.protein >= 15) reasons.push(`Provides ${Math.round(n.protein)} g of the ${Math.round(remaining.protein)} g protein you still need today`)
    }
    if (remaining.fiber > 5 && n.fiber != null && n.fiber >= 3) {
      score += Math.min(n.fiber / remaining.fiber, 1) * 1.5
      reasons.push(`Adds ${Math.round(n.fiber)} g fiber toward your remaining ${Math.round(remaining.fiber)} g`)
    }
    if (fitting.length) score += 1
    else {
      score -= 2
      reasons.push('Even the smallest serving goes over your remaining calories')
    }

    if (personalize) {
      if (profile.favoriteFoods.includes(food.id)) {
        score += 2
        reasons.push('You marked this as a favorite')
      } else if (profile.confirmedFoods.includes(food.id)) {
        score += 1.5
        reasons.push('You confirmed you like this')
      } else {
        const l = freq.get(food.id)
        if (l && l.confidence !== 'low') {
          score += l.confidence === 'high' ? 1.2 : 0.6
          reasons.push(`You log this often (${l.count}×)`)
        }
      }
      const f = fb.get(food.id) ?? 0
      if (f !== 0) {
        score += f * 0.75
        reasons.push(f > 0 ? 'You rated similar suggestions as helpful' : 'Shown less because of your feedback')
      }
      if (profile.budget === 'low') {
        if (food.costTier === 'low') { score += 1; reasons.push('Budget-friendly') }
        if (food.costTier === 'high') score -= 1
      }
      if (profile.availableIngredients.includes(food.id)) {
        score += 1.5
        reasons.push('You have this on hand')
      }
    }
    candidates.push({ food, servingLabel: serving.label, grams: serving.grams, nutrients: n, score, reasons, personalized: personalize })
  }

  candidates.sort((a, b) => b.score - a.score)
  const top = candidates.slice(0, limit)

  // Variety: keep at least one option the user doesn't already eat often.
  if (personalize && top.length === limit && top.every((c) => freq.has(c.food.id))) {
    const fresh = candidates.slice(limit).find((c) => !freq.has(c.food.id) && c.score > 0)
    if (fresh) top[limit - 1] = { ...fresh, reasons: [...fresh.reasons, 'Adds variety to foods you usually eat'] }
  }
  for (const c of top) if (!c.reasons.length) c.reasons.push('Fits your remaining calories')
  return top
}

export interface RoutineDay {
  name: string
  exercises: string[]
}

export function recommendNextWorkout(args: {
  routine: { name: string; days: RoutineDay[] } | null
  lastSessionName: string | null
  profile: Readonly<PersonalizationProfile>
  today: Date
}): { title: string; reason: string } {
  const { routine, lastSessionName, profile, today } = args
  if (!routine || !routine.days.length) return { title: 'Choose a routine', reason: 'Pick or build a routine in Workouts to get a daily suggestion.' }
  const idx = routine.days.findIndex((d) => d.name === lastSessionName)
  const next = routine.days[(idx + 1) % routine.days.length]
  const scheduled = profile.workoutDays.includes(today.getDay())
  const reason = lastSessionName
    ? `Next in your ${routine.name} rotation after ${lastSessionName}.`
    : `First day of your ${routine.name} routine.`
  return {
    title: scheduled ? `${next.name} · ${profile.workoutTime}` : `Rest day (next up: ${next.name})`,
    reason: scheduled ? reason : `Today isn't one of your training days. ${reason}`,
  }
}
