/**
 * Food recognition.
 *
 * Recognition (what foods are in the photo, and roughly how much) is kept separate from nutrition (what those foods
 * contain). The recognizer returns names and estimated grams only; the user matches each to a food record and
 * confirms the portion, and nutrient values come from that record.
 *
 * The backend uses Google Gemini or Claude when the server has an API key for one (sign-in and per-device consent
 * required), and otherwise says honestly that no model is connected.
 */

import { ApiError, BASE } from './api'
import { downscale } from './photoStore'

export interface RecognizedItem {
  name: string
  localName: string
  estimatedGrams: number | null
  confidence: number // 0–1
  note: string
}

export interface RecognitionResult {
  modelName: string | null
  modelConnected: boolean
  isFood: boolean | null
  items: RecognizedItem[]
  message: string
  remainingToday: number | null
}

export interface ScannerStatus {
  modelConnected: boolean
  modelName: string | null
  /** "google" | "anthropic" | null: who receives the photo. */
  provider: string | null
  requiresSignIn: boolean
  dailyLimit: number | null
  remainingToday: number | null
}

const auth = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

async function fail(res: Response): Promise<never> {
  const j = await res.json().catch(() => null)
  throw new ApiError(res.status, typeof j?.detail === 'string' ? j.detail : `Photo analysis failed (${res.status}).`)
}

export async function scannerStatus(token?: string | null): Promise<ScannerStatus> {
  const res = await fetch(`${BASE}/scanner/status`, { headers: auth(token) })
  if (!res.ok) await fail(res)
  const j = await res.json()
  return { modelConnected: j.model_connected, modelName: j.model_name, provider: j.provider ?? null, requiresSignIn: j.requires_sign_in, dailyLimit: j.daily_limit, remainingToday: j.remaining_today }
}

/** Send a photo for recognition. Downscaled to 1280 px JPEG first: smaller upload, lower cost, no location data. */
export async function recognizeFoods(image: Blob, opts: { token?: string | null; consent: boolean }): Promise<RecognitionResult> {
  let upload: Blob = image
  try { upload = await downscale(image, 1280) } catch { /* keep the original if the browser can't decode it */ }
  const body = new FormData()
  body.append('image', upload, 'meal.jpg')
  body.append('consent', String(opts.consent))
  let res: Response
  try {
    res = await fetch(`${BASE}/scanner/recognize`, { method: 'POST', body, headers: auth(opts.token) })
  } catch {
    throw new ApiError(0, "Can't reach the server. Add the foods yourself, or try again when you're online.")
  }
  if (!res.ok) await fail(res)
  const j = await res.json()
  return {
    modelName: j.model_name,
    modelConnected: j.model_connected,
    isFood: j.is_food ?? null,
    message: j.message,
    remainingToday: j.remaining_today ?? null,
    items: (j.items ?? []).map((i: { name: string; local_name: string; estimated_grams: number | null; confidence: number; note: string }) => ({
      name: i.name, localName: i.local_name, estimatedGrams: i.estimated_grams, confidence: i.confidence, note: i.note,
    })),
  }
}
