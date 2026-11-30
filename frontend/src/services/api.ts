/**
 * Typed API client for the GYMnetics FastAPI backend.
 * Base URL: VITE_API_URL (e.g. https://api.example.com/api for the Android build), else same-origin /api.
 */

import type { BarcodeResponse, FoodSearchResponse } from './foodCatalog'
import type { SyncRequest, SyncResponse } from './syncEngine'

import { Capacitor } from '@capacitor/core'

export const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

/**
 * False in the Android app when it was built without a server address. There, '/api' points at the app's own files,
 * which answer with the web page instead of data, so server features are switched off instead of failing oddly.
 */
export const SERVER_CONFIGURED = !!import.meta.env.VITE_API_URL || !Capacitor.isNativePlatform()
export const NO_SERVER_MESSAGE = 'This needs the GYMnetics server, and this copy of the app isn’t connected to one yet. Everything else works offline.'
const UNREACHABLE = 'Can’t reach the GYMnetics server. Check your connection, or try again later.'
const NOT_DATA = 'The GYMnetics server didn’t answer properly. It may be offline or updating; try again later.'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, ...rest } = init
  if (!SERVER_CONFIGURED) throw new ApiError(0, NO_SERVER_MESSAGE)
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...rest,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers ?? {}) },
    })
  } catch {
    throw new ApiError(0, UNREACHABLE)
  }
  return readJson<T>(res)
}

/** A web page instead of JSON means the request never reached the API (wrong address, or a host's error page). */
function isJson(res: Response): boolean {
  return (res.headers.get('content-type') ?? '').includes('json')
}

export async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (!isJson(res)) throw new ApiError(res.status === 404 ? 0 : res.status, res.status === 404 ? NOT_DATA : `The server had a problem (${res.status}). Try again later.`)
    let detail = res.statusText
    try {
      const j = await res.json()
      detail = typeof j.detail === 'string' ? j.detail : Array.isArray(j.detail) ? j.detail.map((d: { msg: string }) => d.msg).join('. ') : detail
    } catch { /* not JSON */ }
    throw new ApiError(res.status, detail || `Request failed (${res.status})`)
  }
  if (res.status === 204) return undefined as T
  if (!isJson(res)) throw new ApiError(0, NOT_DATA)
  return (await res.json()) as T
}

/** fetch for callers that build their own request (uploads): same checks and messages as the JSON helper. */
export async function serverFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!SERVER_CONFIGURED) throw new ApiError(0, NO_SERVER_MESSAGE)
  try {
    return await fetch(`${BASE}${path}`, init)
  } catch {
    throw new ApiError(0, UNREACHABLE)
  }
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: { id: string; email: string | null; display_name: string }
}

export const api = {
  features: () => request<{ assistant: boolean; food_photo_recognition: boolean; ai_provider?: string | null }>('/features'),
  health: () => request<{ status: string; database: string; version: string }>('/health'),
  register: (email: string, password: string, displayName: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, display_name: displayName }) }),
  login: (email: string, password: string) => request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: (token: string) => request<AuthResponse['user']>('/auth/me', { token }),
  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    request<AuthResponse>('/auth/change-password', { method: 'POST', token, body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) }),
  signOutOthers: (token: string) => request<AuthResponse>('/auth/sign-out-others', { method: 'POST', token }),
  sync: (token: string, body: SyncRequest) => request<SyncResponse>('/sync', { method: 'POST', body: JSON.stringify(body), token }),
  deleteAccount: (token: string) => request<void>('/me', { method: 'DELETE', token }),
  bodyTargets: (profile: unknown) => request('/body/targets', { method: 'POST', body: JSON.stringify(profile) }),
  foodSearch: (q: string, sources: string) => request<FoodSearchResponse>(`/foods/search?q=${encodeURIComponent(q)}&sources=${encodeURIComponent(sources)}`),
  foodBarcode: (code: string) => request<BarcodeResponse>(`/foods/barcode/${encodeURIComponent(code)}`),
  assistantStatus: (token: string) => request<AssistantStatus>('/assistant/status', { token }),
  assistantChat: (token: string, messages: ChatTurn[]) =>
    request<AssistantAnswer>('/assistant/chat', { method: 'POST', body: JSON.stringify({ messages, consent: true }), token }),
}

export interface ChatTurn { role: 'user' | 'assistant'; content: string }
export interface AssistantStatus { enabled: boolean; model: string | null; provider?: string | null; daily_limit: number | null; remaining_today: number | null }
export interface AssistantAnswer { reply: string; refused: boolean; model: string; data_used: string[]; remaining_today: number | null }
