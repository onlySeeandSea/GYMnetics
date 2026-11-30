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

import { readJson, serverFetch } from './api'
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

export async function scannerStatus(token?: string | null): Promise<ScannerStatus> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const j = await readJson<any>(await serverFetch('/scanner/status', { headers: auth(token) }))
  return { modelConnected: j.model_connected, modelName: j.model_name, provider: j.provider ?? null, requiresSignIn: j.requires_sign_in, dailyLimit: j.daily_limit, remainingToday: j.remaining_today }
}

/** Send a photo for recognition. Downscaled to 1280 px JPEG first: smaller upload, lower cost, no location data. */
export async function recognizeFoods(image: Blob, opts: { token?: string | null; consent: boolean }): Promise<RecognitionResult> {
  let upload: Blob = image
  try { upload = await downscale(image, 1280) } catch { /* keep the original if the browser can't decode it */ }
  const body = new FormData()
  body.append('image', upload, 'meal.jpg')
  body.append('consent', String(opts.consent))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const j = await readJson<any>(await serverFetch('/scanner/recognize', { method: 'POST', body, headers: auth(opts.token) }))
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

export interface LabelReading {
  isLabel: boolean
  productName: string
  servingSizeG: number | null
  /** Per serving, as printed. null = not printed or not legible (unknown, never zero). */
  perServing: Record<'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'saturated_fat' | 'sodium_mg', number | null>
  message: string
  modelName: string | null
  remainingToday: number | null
}

/** Read a Nutrition Facts panel. Values are transcribed by the AI from the photo, never estimated; the user checks them. */
export async function readLabel(image: Blob, opts: { token?: string | null; consent: boolean }): Promise<LabelReading> {
  let upload: Blob = image
  try { upload = await downscale(image, 1600) } catch { /* keep the original */ }
  const body = new FormData()
  body.append('image', upload, 'label.jpg')
  body.append('consent', String(opts.consent))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const j = await readJson<any>(await serverFetch('/scanner/label', { method: 'POST', body, headers: auth(opts.token) }))
  return { isLabel: !!j.is_label, productName: j.product_name ?? '', servingSizeG: j.serving_size_g ?? null, perServing: j.per_serving,
           message: j.message, modelName: j.model_name ?? null, remainingToday: j.remaining_today ?? null }
}
