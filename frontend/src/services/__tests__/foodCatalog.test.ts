import { describe, expect, it } from 'vitest'
import { describeStatus, toFood, type FoodOut } from '../foodCatalog'
import { isSafeFor } from '@/domain/personalization'

// TEST FIXTURE: shape of a backend food record; names and values are made up.
const usda: FoodOut = {
  id: 'usda-900001', name: 'TEST FIXTURE grain', local_name: null, category: 'grain',
  nutrients_per_100g: { kcal: 120, protein: 3, fiber: null, bogus: 5 }, servings: [{ label: '1 cup (150 g)', grams: 150 }],
  allergens: [], tags: ['allergens_not_provided', 'diet_unknown'], cost_tier: 'medium', source: 'usda_fdc', source_ref: 'fdc:900001',
  source_label: 'USDA FoodData Central, SR Legacy, FDC ID 900001', barcode: null, last_verified_at: null, retrieved_at: '2026-11-29T00:00:00Z',
}

describe('toFood', () => {
  it('maps a database record, keeping unknowns as null and dropping unknown keys', () => {
    const f = toFood(usda)
    expect(f.source).toMatchObject({ origin: 'database', provider: 'usda_fdc', ref: 'fdc:900001' })
    expect(f.per100g).toEqual({ kcal: 120, protein: 3, fiber: null })
    expect(f.servings[0].grams).toBe(150)
  })
  it('falls back to a known category and a 100 g serving', () => {
    const f = toFood({ ...usda, category: 'meat', servings: [] })
    expect(f.category).toBe('dish')
    expect(f.servings).toEqual([{ label: '100 g', grams: 100 }])
  })
  it('keeps illustrative records labelled as illustrative', () => {
    expect(toFood({ ...usda, source: 'illustrative' }).source.origin).toBe('illustrative')
  })
})

describe('safety filter with database foods', () => {
  it('treats a record without allergen or diet data as unsafe only when the user has rules', () => {
    const f = toFood(usda)
    expect(isSafeFor(f, { allergies: [], restrictions: [] })).toBe(true)
    expect(isSafeFor(f, { allergies: ['peanut'], restrictions: [] })).toBe(false)
    expect(isSafeFor(f, { allergies: [], restrictions: ['vegetarian'] })).toBe(false)
  })
})

describe('describeStatus', () => {
  it('explains sources that returned nothing', () => {
    expect(describeStatus({ source: 'usda_fdc', status: 'not_configured', count: 0, message: null })).toMatch(/USDA FoodData Central isn't set up/)
    expect(describeStatus({ source: 'open_food_facts', status: 'ok', count: 3, message: null })).toBeNull()
  })
})
