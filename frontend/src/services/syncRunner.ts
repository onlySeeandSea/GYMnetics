import { useEffect } from 'react'
import { useApp } from '@/store/useApp'
import { api, ApiError } from './api'
import { collectChanges, mergeResponse } from './syncEngine'

let inFlight: Promise<void> | null = null

/** Push local changes and pull server changes once. Safe to call repeatedly. */
export function runSync(): Promise<void> {
  if (inFlight) return inFlight
  inFlight = (async () => {
    const { auth, setSync, setAuth } = useApp.getState()
    if (!auth) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSync({ status: 'offline', error: null })
      return
    }
    setSync({ status: 'syncing', error: null })
    const pushedAt = new Date().toISOString()
    const req = collectChanges(useApp.getState())
    try {
      const res = await api.sync(auth.token, req)
      // Merge against the latest state: the user may have edited while the request was in flight.
      useApp.getState().applySynced(mergeResponse(useApp.getState(), res, pushedAt))
      if (res.rejected.length) useApp.getState().setSync({ error: `${res.rejected.length} record(s) were rejected by the server and stay on this device only.` })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setAuth(null)
        setSync({ status: 'error', error: 'Your session expired. Sign in again to keep syncing.' })
      } else {
        setSync({ status: e instanceof ApiError && e.status === 0 ? 'offline' : 'error', error: e instanceof Error ? e.message : 'Sync failed' })
      }
    }
  })().finally(() => {
    inFlight = null
  })
  return inFlight
}

/** Sync shortly after local changes, every minute, and when the device comes back online. */
export function useAutoSync() {
  const signedIn = useApp((s) => !!s.auth)
  useEffect(() => {
    if (!signedIn) return
    void runSync()
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsub = useApp.subscribe((s, prev) => {
      if (s.sync !== prev.sync || s.auth !== prev.auth) return // ignore our own bookkeeping
      clearTimeout(timer)
      timer = setTimeout(() => void runSync(), 2500)
    })
    const interval = setInterval(() => void runSync(), 60_000)
    const online = () => void runSync()
    window.addEventListener('online', online)
    return () => {
      unsub()
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('online', online)
    }
  }, [signedIn])
}
