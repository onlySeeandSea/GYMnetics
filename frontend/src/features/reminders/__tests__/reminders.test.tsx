import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RemindersCard } from '../RemindersCard'
import { checkWebReminders, progressOf } from '@/services/reminders'
import { useApp } from '@/store/useApp'
import { todayISO } from '@/lib/utils'

class FakeNotification {
  static permission: NotificationPermission = 'default'
  static requestPermission = vi.fn(async () => { FakeNotification.permission = 'granted'; return 'granted' as NotificationPermission })
  static shown: { title: string; body?: string }[] = []
  onclick: (() => void) | null = null
  constructor(title: string, opts?: NotificationOptions) { FakeNotification.shown.push({ title, body: opts?.body }) }
  close() {}
}

describe('reminders', () => {
  beforeEach(() => {
    localStorage.clear()
    useApp.getState().resetAll()
    FakeNotification.permission = 'default'
    FakeNotification.shown = []
    vi.stubGlobal('Notification', FakeNotification)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('asks for permission only when the button is pressed, then turns reminders on for this device', async () => {
    const user = userEvent.setup()
    render(<RemindersCard />)
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: /Turn on reminders/ }))
    expect(FakeNotification.requestPermission).toHaveBeenCalledOnce()
    expect(useApp.getState().notificationsEnabled).toBe(true)
    expect(await screen.findByText('Reminders are on for this device.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Send a test/ }))
    expect(FakeNotification.shown[0].title).toBe('GYMnetics reminders are on')
  })

  it('explains a blocked permission', async () => {
    FakeNotification.requestPermission.mockImplementationOnce(async () => { FakeNotification.permission = 'denied'; return 'denied' })
    const user = userEvent.setup()
    render(<RemindersCard />)
    await user.click(await screen.findByRole('button', { name: /Turn on reminders/ }))
    expect(await screen.findByText(/Notifications are blocked/)).toBeInTheDocument()
    expect(useApp.getState().notificationsEnabled).toBe(false)
  })

  it('shows a due reminder once and skips meals already logged', async () => {
    const s = useApp.getState()
    const lunch = new Date(); lunch.setHours(12, 0, 0, 0)
    const before = new Date(lunch.getTime() - 60_000)
    s.setPersonalization({ reminders: { meals: true, water: false, supplements: false, workouts: false, frequency: 'normal' } })
    await checkWebReminders(useApp.getState(), before, lunch)
    expect(FakeNotification.shown.map((n) => n.title)).toEqual(['Lunch time'])
    await checkWebReminders(useApp.getState(), before, lunch) // same window again: not repeated
    expect(FakeNotification.shown).toHaveLength(1)

    localStorage.clear()
    FakeNotification.shown = []
    s.logFood({ meal: 'lunch', foodId: 'x', foodName: 'X', servingLabel: '100 g', grams: 100, nutrients: {}, sourceLabel: 'test', date: todayISO(lunch) })
    expect(progressOf(useApp.getState(), todayISO(lunch)).mealsLogged).toContain('lunch')
    await checkWebReminders(useApp.getState(), before, lunch)
    expect(FakeNotification.shown).toEqual([])
  })
})
