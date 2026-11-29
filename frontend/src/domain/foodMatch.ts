// Match a food name from photo recognition to food records. The recognizer only names foods; nutrients always come
// from the record the user picks.

import type { Food } from './nutrients'

const STOP = new Set(['and', 'with', 'the', 'of', 'a', 'in', 'cooked', 'raw', 'plain', 'fresh', 'ng', 'na', 'sa', 'at'])
export const tokens = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t))

/** Share of the query's words found in the food's name or local name (0–1). Words in the query matter, not extra words in the record. */
export function matchScore(query: string[], food: Food): number {
  if (!query.length) return 0
  const have = new Set([...tokens(food.name), ...tokens(food.localName ?? '')])
  const hit = query.filter((t) => have.has(t) || [...have].some((h) => (h.length > 3 && t.length > 3) && (h.startsWith(t) || t.startsWith(h)))).length
  return hit / query.length
}

/** Best food records for a recognised item, using both its English and local names. */
export function matchFoods(item: { name: string; localName?: string }, foods: Food[], limit = 3, minScore = 0.5): Food[] {
  const qs = [tokens(item.name), tokens(item.localName ?? '')].filter((q) => q.length)
  return foods
    .map((f) => ({ f, s: Math.max(0, ...qs.map((q) => matchScore(q, f))) }))
    .filter((x) => x.s >= minScore)
    .sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length)
    .slice(0, limit)
    .map((x) => x.f)
}
