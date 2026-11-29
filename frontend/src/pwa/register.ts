/**
 * Service worker registration and install prompt, for the web/PWA build only.
 * Skipped in development, in tests and inside the Capacitor Android app (which already ships its files offline).
 */
import { Capacitor } from '@capacitor/core'
import { useSyncExternalStore } from 'react'

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

interface PwaState { updateReady: boolean; canInstall: boolean; installed: boolean }
let state: PwaState = { updateReady: false, canInstall: false, installed: false }
let waiting: ServiceWorker | null = null
let installEvent: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<PwaState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()) }

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || isNativeApp() || !('serviceWorker' in navigator)) return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallPromptEvent; set({ canInstall: true }) })
  window.addEventListener('appinstalled', () => { installEvent = null; set({ canInstall: false, installed: true }) })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const track = (sw: ServiceWorker | null) => {
        if (!sw) return
        sw.addEventListener('statechange', () => {
          // Only offer an update when an older version is running; the first install is silent.
          if (sw.state === 'installed' && navigator.serviceWorker.controller) { waiting = sw; set({ updateReady: true }) }
        })
      }
      if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; set({ updateReady: true }) }
      track(reg.installing)
      reg.addEventListener('updatefound', () => track(reg.installing))
      // Check for a new release every hour while the app stays open.
      setInterval(() => { void reg.update() }, 60 * 60 * 1000)
    }).catch(() => { /* offline support is a progressive enhancement */ })
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && waiting) { reloading = true; window.location.reload() } })
  })
}

export function applyUpdate(): void {
  waiting?.postMessage('SKIP_WAITING')
}

export async function promptInstall(): Promise<boolean> {
  if (!installEvent) return false
  await installEvent.prompt()
  const { outcome } = await installEvent.userChoice
  installEvent = null
  set({ canInstall: false, installed: outcome === 'accepted' })
  return outcome === 'accepted'
}

export function usePwa(): PwaState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}
