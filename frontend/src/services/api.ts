/**
 * Typed API client for the GYMnetics FastAPI backend.
 * The MVP screens read from the local store; this client is used for the backend health
 * indicator and server-side calculations, and becomes the main data path in Milestone 2.
 */

const BASE = import.meta.env.VITE_API_URL ?? '/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  return res.json() as Promise<T>
}

export const api = {
  health: () => request<{ status: string; database: string; version: string }>('/health'),
  bodyTargets: (profile: unknown) => request('/body/targets', { method: 'POST', body: JSON.stringify(profile) }),
  searchFoods: (q: string) => request(`/foods?q=${encodeURIComponent(q)}`),
}
