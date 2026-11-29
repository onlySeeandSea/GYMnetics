import { afterEach, describe, expect, it, vi } from 'vitest'

const minimizeApp = vi.fn(async () => {})
vi.mock('@capacitor/app', () => ({ App: { minimizeApp: () => minimizeApp(), addListener: vi.fn() } }))

import { backAction, handleBack, pathOfHash, pushBackHandler } from '../backButton'

describe('backAction', () => {
  it('closes an open panel before anything else', () => {
    expect(backAction({ panelOpen: true, path: '/', canGoBack: false })).toBe('close_panel')
  })
  it('goes back a screen when there is history', () => {
    expect(backAction({ panelOpen: false, path: '/workouts', canGoBack: true })).toBe('history_back')
  })
  it('goes to the dashboard from a page opened directly (e.g. from a notification)', () => {
    expect(backAction({ panelOpen: false, path: '/hydration', canGoBack: false })).toBe('go_home')
  })
  it('leaves the app only from the dashboard or onboarding', () => {
    expect(backAction({ panelOpen: false, path: '/', canGoBack: true })).toBe('minimize')
    expect(backAction({ panelOpen: false, path: '/onboarding', canGoBack: true })).toBe('minimize')
  })
  it('reads the route from a hash URL', () => {
    expect(pathOfHash('#/workouts?tab=history')).toBe('/workouts')
    expect(pathOfHash('')).toBe('/')
    expect(pathOfHash('#/')).toBe('/')
  })
})

describe('handleBack', () => {
  afterEach(() => { window.location.hash = '' })

  it('closes the most recently opened panel, then the next', () => {
    const a = vi.fn(); const b = vi.fn()
    const offA = pushBackHandler(a); const offB = pushBackHandler(b)
    expect(handleBack(true, '#/')).toBe('close_panel')
    expect(b).toHaveBeenCalledOnce(); expect(a).not.toHaveBeenCalled()
    offB()
    handleBack(true, '#/')
    expect(a).toHaveBeenCalledOnce()
    offA()
  })
  it('navigates home or minimizes when no panel is open', () => {
    expect(handleBack(false, '#/sleep')).toBe('go_home')
    expect(window.location.hash).toBe('#/')
    expect(handleBack(false, '#/')).toBe('minimize')
    expect(minimizeApp).toHaveBeenCalledOnce()
  })
})
