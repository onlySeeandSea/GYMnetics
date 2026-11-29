// Reminder planning. Pure functions: given preferences, schedules and today's progress, list the reminders that are
// due in a time window. Delivery (web notifications or Android local notifications) lives in services/reminders.ts.
//
// Rules
// - Meals: at each meal time, skipped when that meal is already logged.
// - Water: every 90/120/180 min (high/normal/low) between breakfast and an hour after dinner, skipped when intake is
//   already on pace. Never sent under a medical fluid restriction: GYMnetics must not nudge someone to drink more.
// - Supplements: at each scheduled time, grouped, skipped once the day's planned servings are logged.
// - Workouts: 30 min before the workout time on workout days, skipped if a workout is already saved that day.

export type ReminderKind = 'meals' | 'water' | 'supplements' | 'workouts'
export type MealName = 'breakfast' | 'lunch' | 'dinner'

export interface ReminderPrefs {
  meals: boolean
  water: boolean
  supplements: boolean
  workouts: boolean
  frequency: 'low' | 'normal' | 'high'
}

export interface ReminderInputs {
  prefs: ReminderPrefs
  mealTimes: Record<MealName, string> // HH:MM
  workoutDays: number[] // 0 = Sunday
  workoutTime: string
  supplements: { id: string; name: string; servingsPerDay: number; time: string; active: boolean }[]
  /** Daily water target in ml; null when the user has a fluid restriction (no water reminders). */
  waterTargetMl: number | null
}

export interface DayProgress {
  mealsLogged: MealName[]
  waterMl: number
  supplementServings: Record<string, number>
  workedOut: boolean
}

export interface Reminder {
  /** Stable id, e.g. "water:2026-11-29:10:00". Used to avoid sending the same reminder twice. */
  id: string
  kind: ReminderKind
  at: Date
  title: string
  body: string
  /** In-app route to open, e.g. "/hydration". */
  route: string
}

export const WATER_INTERVAL_MIN = { low: 180, normal: 120, high: 90 } as const
const WORKOUT_LEAD_MIN = 30

export function parseTime(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  return h < 24 && min < 60 ? h * 60 + min : null
}

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
export const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const at = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60)
const roundTo = (v: number, step: number) => Math.round(v / step) * step

/** Water reminder times (minutes after midnight) for a day. */
export function waterTimes(mealTimes: Record<MealName, string>, frequency: ReminderPrefs['frequency']): number[] {
  let start = parseTime(mealTimes.breakfast) ?? 8 * 60
  let end = (parseTime(mealTimes.dinner) ?? 19 * 60) + 60
  if (end <= start) { start = 8 * 60; end = 20 * 60 }
  const step = WATER_INTERVAL_MIN[frequency]
  const out: number[] = []
  for (let t = start + step; t <= Math.min(end, 23 * 60 + 59); t += step) out.push(t)
  return out
}

/** How much water should be in by `minute`, assuming an even pace through the drinking window. */
export function waterExpectedBy(minute: number, targetMl: number, mealTimes: Record<MealName, string>): number {
  let start = parseTime(mealTimes.breakfast) ?? 8 * 60
  let end = (parseTime(mealTimes.dinner) ?? 19 * 60) + 60
  if (end <= start) { start = 8 * 60; end = 20 * 60 }
  const frac = Math.min(1, Math.max(0, (minute - start) / (end - start)))
  return targetMl * frac
}

/**
 * Reminders due in [from, until). `progressFor(date)` returns what is already logged for a day, or null when unknown
 * (future days); unknown days are never suppressed.
 */
export function planReminders(input: ReminderInputs, from: Date, until: Date, progressFor: (date: string) => DayProgress | null): Reminder[] {
  const out: Reminder[] = []
  const { prefs } = input
  for (let day = new Date(from.getFullYear(), from.getMonth(), from.getDate()); day < until; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const date = localDate(day)
    const progress = progressFor(date)
    const push = (r: Omit<Reminder, 'at'> & { minute: number }) => {
      const when = at(day, r.minute)
      if (when >= from && when < until) out.push({ id: r.id, kind: r.kind, title: r.title, body: r.body, route: r.route, at: when })
    }

    if (prefs.meals) {
      for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
        const m = parseTime(input.mealTimes[meal])
        if (m == null || progress?.mealsLogged.includes(meal)) continue
        push({ id: `meals:${date}:${meal}`, kind: 'meals', minute: m, title: `${meal[0].toUpperCase()}${meal.slice(1)} time`, body: `Log your ${meal} to keep today's totals accurate.`, route: '/nutrition' })
      }
    }

    if (prefs.water && input.waterTargetMl != null && input.waterTargetMl > 0) {
      for (const m of waterTimes(input.mealTimes, prefs.frequency)) {
        const expected = waterExpectedBy(m, input.waterTargetMl, input.mealTimes)
        if (progress && progress.waterMl >= expected) continue
        const behind = progress ? roundTo(expected - progress.waterMl, 50) : null
        push({
          id: `water:${date}:${hhmm(m)}`, kind: 'water', minute: m, title: 'Water check',
          body: behind && behind >= 100 ? `About ${behind} ml to get back on pace for your ${input.waterTargetMl} ml target.` : `Time for a glass of water. Today's target: ${input.waterTargetMl} ml.`,
          route: '/hydration',
        })
      }
    }

    if (prefs.supplements) {
      const groups = new Map<number, string[]>()
      for (const s of input.supplements) {
        const m = parseTime(s.time)
        if (!s.active || m == null) continue
        if (progress && (progress.supplementServings[s.id] ?? 0) >= s.servingsPerDay) continue
        groups.set(m, [...(groups.get(m) ?? []), s.name])
      }
      for (const [m, names] of groups) {
        push({ id: `supplements:${date}:${hhmm(m)}`, kind: 'supplements', minute: m, title: 'Supplements', body: `Scheduled now: ${names.join(', ')}.`, route: '/supplements' })
      }
    }

    if (prefs.workouts && input.workoutDays.includes(day.getDay()) && !progress?.workedOut) {
      const m = parseTime(input.workoutTime)
      if (m != null) {
        push({ id: `workouts:${date}`, kind: 'workouts', minute: Math.max(0, m - WORKOUT_LEAD_MIN), title: 'Training in 30 minutes', body: 'Discipline is the key. Your session is coming up.', route: '/workouts' })
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))
}

/** Reminders whose time fell in (lastCheck, now], at most `graceMin` late, not already sent. */
export function dueReminders(plan: Reminder[], lastCheck: Date, now: Date, sent: ReadonlySet<string>, graceMin = 15): Reminder[] {
  const earliest = Math.max(lastCheck.getTime(), now.getTime() - graceMin * 60_000)
  return plan.filter((r) => r.at.getTime() > earliest && r.at.getTime() <= now.getTime() && !sent.has(r.id))
}

/** Positive 31-bit integer id for Android local notifications (which need numeric ids). */
export function numericId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0
  return (h & 0x7fffffff) || 1
}
