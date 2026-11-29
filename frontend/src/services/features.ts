import { useEffect } from 'react'
import { useApp } from '@/store/useApp'
import { api } from './api'

/** Ask the server which optional features it offers. Offline or unreachable: keep what we last saw. */
export async function refreshFeatures(): Promise<void> {
  try {
    const f = await api.features()
    useApp.getState().setServerFeatures({ assistant: !!f.assistant, foodPhotos: !!f.food_photo_recognition, aiProvider: f.ai_provider ?? null })
  } catch { /* keep the last known value */ }
}

/** Mounted once in App. */
export function useServerFeatures(): void {
  useEffect(() => {
    void refreshFeatures()
    const online = () => void refreshFeatures()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [])
}
