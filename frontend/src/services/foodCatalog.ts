/**
 * Food database client: maps the backend's food records (USDA FoodData Central, Open Food Facts, FNRI, cached copies)
 * into the app's Food shape. Unknown nutrients stay null; nothing is filled in.
 */

import { FOOD_CATEGORIES, NUTRIENT_META, type Food, type NutrientKey, type NutrientValues } from '@/domain/nutrients'
import type { FoodProvider, SourceInfo } from '@/domain/types'
import { api } from './api'

export interface FoodOut {
  id: string
  name: string
  local_name: string | null
  category: string
  nutrients_per_100g: Record<string, number | null>
  servings: { label: string; grams: number }[]
  allergens: string[]
  tags: string[]
  cost_tier: string
  source: string
  source_ref?: string | null
  source_label: string
  barcode?: string | null
  last_verified_at: string | null
  retrieved_at?: string | null
}

export type SourceState = 'ok' | 'not_configured' | 'unavailable' | 'disabled' | 'skipped'
export interface SourceStatus { source: 'local' | FoodProvider | string; status: SourceState; count: number; message: string | null }
export interface FoodSearchResponse { query: string; results: FoodOut[]; sources: SourceStatus[] }
export interface BarcodeResponse { barcode: string; food: FoodOut; cached: boolean; stale: boolean; source_status: SourceStatus }

const PROVIDERS: FoodProvider[] = ['usda_fdc', 'open_food_facts', 'fnri']
export const SOURCE_NAMES: Record<string, string> = { local: 'GYMnetics catalogue', usda_fdc: 'USDA FoodData Central', open_food_facts: 'Open Food Facts', fnri: 'FNRI' }

export function toFood(f: FoodOut): Food {
  const per100g: NutrientValues = {}
  for (const [k, v] of Object.entries(f.nutrients_per_100g)) {
    if (k in NUTRIENT_META) per100g[k as NutrientKey] = typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  const provider = PROVIDERS.find((p) => p === f.source)
  const source: SourceInfo = provider
    ? { origin: 'database', provider, label: f.source_label, verifiedAt: f.last_verified_at, ref: f.source_ref ?? undefined, retrievedAt: f.retrieved_at ?? undefined }
    : { origin: f.source === 'illustrative' ? 'illustrative' : 'user', label: f.source_label, verifiedAt: f.last_verified_at }
  const servings = f.servings.filter((s) => s.grams > 0)
  return {
    id: f.id,
    name: f.name,
    localName: f.local_name ?? undefined,
    category: (FOOD_CATEGORIES as string[]).includes(f.category) ? (f.category as Food['category']) : 'dish',
    per100g,
    servings: servings.length ? servings : [{ label: '100 g', grams: 100 }],
    source,
    allergens: f.allergens,
    tags: f.tags,
    costTier: f.cost_tier === 'low' || f.cost_tier === 'high' ? f.cost_tier : 'medium',
    barcode: f.barcode ?? undefined,
  }
}

export async function searchFoodDatabases(q: string, sources = 'usda_fdc,open_food_facts') {
  const r = await api.foodSearch(q, sources)
  return { foods: r.results.map(toFood), sources: r.sources }
}

export async function lookupBarcode(code: string) {
  const r = await api.foodBarcode(code)
  return { food: toFood(r.food), cached: r.cached, stale: r.stale, status: r.source_status }
}

/** Plain-language status line for a source that returned nothing useful. */
export function describeStatus(s: SourceStatus): string | null {
  const name = SOURCE_NAMES[s.source] ?? s.source
  if (s.status === 'ok') return null
  if (s.status === 'not_configured') return `${name} isn't set up on this server.`
  if (s.status === 'disabled') return `${name} is turned off on this server.`
  if (s.status === 'skipped') return null
  return `${name} is unavailable right now. ${s.message ?? ''}`.trim()
}
