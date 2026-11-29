// Android hardware back button. Without a handler, Capacitor's WebView closes the app from any screen.
// Order: close the top open panel → go back a screen → go to the dashboard → leave the app (minimize).

import { useEffect } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

type Handler = () => void
const stack: Handler[] = []

/** Register a panel that the back button should close first. Returns the unregister function. */
export function pushBackHandler(close: Handler): () => void {
  stack.push(close)
  return () => {
    const i = stack.lastIndexOf(close)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** Close the panel while it is open. */
export function useBackHandler(open: boolean, close: Handler): void {
  useEffect(() => (open ? pushBackHandler(close) : undefined), [open, close])
}

export type BackAction = 'close_panel' | 'history_back' | 'go_home' | 'minimize'

export function backAction(opts: { panelOpen: boolean; path: string; canGoBack: boolean }): BackAction {
  if (opts.panelOpen) return 'close_panel'
  const atHome = opts.path === '/' || opts.path === ''
  if (atHome || opts.path === '/onboarding') return 'minimize'
  return opts.canGoBack ? 'history_back' : 'go_home'
}

/** Route path from a HashRouter URL hash ("#/workouts?x" → "/workouts"). */
export const pathOfHash = (hash: string) => hash.replace(/^#/, '').split('?')[0] || '/'

export function handleBack(canGoBack: boolean, hash = window.location.hash): BackAction {
  const action = backAction({ panelOpen: stack.length > 0, path: pathOfHash(hash), canGoBack })
  if (action === 'close_panel') stack[stack.length - 1]()
  else if (action === 'history_back') window.history.back()
  else if (action === 'go_home') window.location.hash = '#/'
  else void CapApp.minimizeApp()
  return action
}

/** Mounted once in App. Does nothing outside the Android/iOS app. */
export function useNativeBackButton(): void {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapApp.addListener('backButton', ({ canGoBack }) => { handleBack(canGoBack) })
    return () => { void sub.then((h) => h.remove()) }
  }, [])
}
