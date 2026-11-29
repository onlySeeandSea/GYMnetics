/**
 * Reminder delivery.
 * - Android app: reminders for the next 48 hours are scheduled as local notifications and re-planned whenever the
 *   relevant data changes, so a meal you've logged no longer pings you.
 * - Web / PWA: browsers can't schedule notifications for later without a push server, so reminders are shown
 *   while GYMnetics is open (any tab or the installed app window), checked every minute.
 * Notifications are opt-in per device (`notificationsEnabled`), and permission is only requested from a button press.
 */
import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { App as CapApp } from '@capacitor/app'
import { dueReminders, localDate, numericId, planReminders, type DayProgress, type Reminder, type ReminderInputs } from '@/domain/reminders'
import { hydrationTargetOf, waterToday } from '@/store/selectors'
import { useApp, type AppState } from '@/store/useApp'

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported'
const native = () => Capacitor.isNativePlatform()
const SENT_KEY = 'gymnetics:reminders-sent'

export function inputsOf(s: AppState): ReminderInputs {
  const p = s.personalization
  return {
    prefs: p.reminders, mealTimes: p.mealTimes, workoutDays: p.workoutDays, workoutTime: p.workoutTime,
    supplements: s.supplements.map((x) => ({ id: x.id, name: x.name, servingsPerDay: x.servingsPerDay, time: x.time, active: x.active })),
    waterTargetMl: s.hydration.fluidRestricted ? null : hydrationTargetOf(s).targetMl,
  }
}

export function progressOf(s: AppState, date: string): DayProgress {
  const supplementServings: Record<string, number> = {}
  for (const l of s.supplementLogs) if (l.date === date) supplementServings[l.supplementId] = (supplementServings[l.supplementId] ?? 0) + l.servings
  return {
    mealsLogged: [...new Set(s.foodLogs.filter((l) => l.date === date).map((l) => l.meal))].filter((m): m is DayProgress['mealsLogged'][number] => m !== 'snack'),
    waterMl: waterToday(s, date),
    supplementServings,
    workedOut: s.workouts.some((w) => !w.demo && localDate(new Date(w.date)) === date),
  }
}

/** Upcoming reminders, using today's progress. Later days are not suppressed (nothing logged yet). */
export function upcoming(s: AppState, from = new Date(), hours = 48): Reminder[] {
  const today = localDate(from)
  return planReminders(inputsOf(s), from, new Date(from.getTime() + hours * 3_600_000), (d) => (d === today ? progressOf(s, d) : null))
}

export async function permissionState(): Promise<PermissionState> {
  if (native()) {
    const r = await LocalNotifications.checkPermissions()
    return r.display === 'granted' ? 'granted' : r.display === 'denied' ? 'denied' : 'prompt'
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission === 'default' ? 'prompt' : Notification.permission
}

export async function requestPermission(): Promise<PermissionState> {
  if (native()) {
    const r = await LocalNotifications.requestPermissions()
    return r.display === 'granted' ? 'granted' : 'denied'
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  const r = await Notification.requestPermission()
  return r === 'default' ? 'prompt' : r
}

async function showWeb(r: Pick<Reminder, 'id' | 'title' | 'body' | 'route'>): Promise<void> {
  const options: NotificationOptions = { body: r.body, tag: r.id, icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { route: r.route } }
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (reg) return reg.showNotification(r.title, options)
  const n = new Notification(r.title, options)
  n.onclick = () => { window.focus(); window.location.hash = `#${r.route}`; n.close() }
}

export async function sendTestReminder(): Promise<void> {
  const r = { id: `test:${Date.now()}`, title: 'GYMnetics reminders are on', body: 'You will get reminders like this one at the times you set.', route: '/personalization' }
  if (native()) {
    await LocalNotifications.schedule({ notifications: [{ id: numericId(r.id), title: r.title, body: r.body, extra: { route: r.route }, schedule: { at: new Date(Date.now() + 1000) } }] })
    return
  }
  await showWeb(r)
}

function loadSent(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as string[]
    return new Set(raw)
  } catch {
    return new Set()
  }
}
function saveSent(sent: Set<string>, now: Date) {
  // Keep two days of ids (they embed the date), so the list never grows.
  const keep = new Set([localDate(now), localDate(new Date(now.getTime() - 86_400_000))])
  localStorage.setItem(SENT_KEY, JSON.stringify([...sent].filter((id) => keep.has(id.split(':')[1]))))
}

/** Web: show reminders that came due since the last check. Exported for tests. */
export async function checkWebReminders(s: AppState, lastCheck: Date, now: Date): Promise<Reminder[]> {
  const sent = loadSent()
  const today = localDate(now)
  const plan = planReminders(inputsOf(s), new Date(now.getTime() - 16 * 60_000), new Date(now.getTime() + 60_000), (d) => (d === today ? progressOf(s, d) : null))
  const due = dueReminders(plan, lastCheck, now, sent)
  for (const r of due) {
    sent.add(r.id)
    await showWeb(r)
  }
  if (due.length) saveSent(sent, now)
  return due
}

/** Android: replace all scheduled GYMnetics reminders with a fresh 48-hour plan. */
export async function rescheduleNative(s: AppState): Promise<number> {
  const pending = await LocalNotifications.getPending()
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
  if (!s.notificationsEnabled) return 0
  const plan = upcoming(s).slice(0, 60)
  if (plan.length) {
    await LocalNotifications.schedule({
      notifications: plan.map((r) => ({ id: numericId(r.id), title: r.title, body: r.body, extra: { route: r.route }, schedule: { at: r.at, allowWhileIdle: true }, smallIcon: 'ic_stat_gymnetics', iconColor: '#22c55e' })),
    })
  }
  return plan.length
}

/** Mounted once in App. */
export function useReminders(): void {
  const enabled = useApp((s) => s.notificationsEnabled)
  useEffect(() => {
    if (!enabled) {
      if (native()) void rescheduleNative(useApp.getState()).catch(() => {})
      return
    }
    if (native()) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const run = () => { void permissionState().then((p) => (p === 'granted' ? rescheduleNative(useApp.getState()) : 0)).catch(() => {}) }
      run()
      const unsub = useApp.subscribe((s, prev) => {
        if (s.foodLogs === prev.foodLogs && s.waterLogs === prev.waterLogs && s.supplementLogs === prev.supplementLogs && s.workouts === prev.workouts
          && s.supplements === prev.supplements && s.personalization === prev.personalization && s.hydration === prev.hydration) return
        clearTimeout(timer)
        timer = setTimeout(run, 3000)
      })
      const tap = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
        const route = (a.notification.extra as { route?: string } | undefined)?.route
        if (route) window.location.hash = `#${route}`
      })
      // Back in the foreground: extend the 48-hour plan and drop reminders for things logged elsewhere (sync).
      const resume = CapApp.addListener('resume', run)
      return () => { unsub(); clearTimeout(timer); void tap.then((h) => h.remove()); void resume.then((h) => h.remove()) }
    }
    if (typeof Notification === 'undefined') return
    let last = new Date(Date.now() - 15 * 60_000)
    const tick = () => {
      if (Notification.permission !== 'granted') return
      const now = new Date()
      void checkWebReminders(useApp.getState(), last, now).catch(() => {})
      last = now
    }
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [enabled])
}
