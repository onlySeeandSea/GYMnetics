import { describe, expect, it } from 'vitest'
import { aggregate, atwaterKcal, progress, recipePerServing, scaleNutrients } from '../nutrients'
import { SAMPLE_FOODS } from '@/data/foods'

describe('scaleNutrients', () => {
  it('scales per-100 g values linearly', () => {
    const r = scaleNutrients({ kcal: 130, protein: 2.7 }, 158)
    expect(r.kcal).toBeCloseTo(205.4)
    expect(r.protein).toBeCloseTo(4.266)
  })
  it('keeps unknown values as null, never zero', () => {
    const r = scaleNutrients({ kcal: 100, vitD: null }, 200)
    expect(r.vitD).toBeNull()
  })
  it('rejects negative amounts', () => {
    expect(() => scaleNutrients({ kcal: 1 }, -5)).toThrow()
  })
})

describe('aggregate', () => {
  it('sums known values and counts unknowns separately', () => {
    const t = aggregate([{ kcal: 100, vitC: 10 }, { kcal: 50, vitC: null }, { kcal: 25 }])
    expect(t.kcal.value).toBe(175)
    expect(t.kcal.unknownCount).toBe(0)
    expect(t.vitC.value).toBe(10)
    expect(t.vitC.knownCount).toBe(1)
    expect(t.vitC.unknownCount).toBe(2)
  })
})

describe('recipePerServing', () => {
  it('divides ingredient totals by servings', () => {
    const r = recipePerServing([{ per100g: { kcal: 100, protein: 10 }, grams: 200 }, { per100g: { kcal: 50, protein: null }, grams: 100 }], 2)
    expect(r.kcal).toBe(125)
    expect(r.protein).toBe(10)
  })
  it('reports unknown when no ingredient has data', () => {
    const r = recipePerServing([{ per100g: { kcal: 100 }, grams: 100 }], 1)
    expect(r.selenium).toBeNull()
  })
  it('rejects zero servings', () => {
    expect(() => recipePerServing([], 0)).toThrow()
  })
})

describe('progress', () => {
  it('computes remaining and percentage', () => {
    expect(progress(1500, 2000)).toEqual({ consumed: 1500, target: 2000, remaining: 500, pct: 75 })
    expect(progress(10, 0).pct).toBe(0)
  })
})

describe('sample dataset sanity', () => {
  it('every food has a source label, at least one serving and plausible energy (Atwater within 20%)', () => {
    for (const f of SAMPLE_FOODS) {
      expect(f.source.label.length).toBeGreaterThan(0)
      expect(f.servings.length).toBeGreaterThan(0)
      const a = atwaterKcal(f.per100g)
      // General Atwater factors overestimate leafy vegetables (fibre-rich, low-energy protein), so allow more slack there.
      const tol = f.category === 'vegetable' ? 0.35 : 0.2
      if (a != null && f.per100g.kcal) expect(Math.abs(a - f.per100g.kcal) / f.per100g.kcal, f.id).toBeLessThan(tol)
    }
  })
  it('ids are unique', () => {
    expect(new Set(SAMPLE_FOODS.map((f) => f.id)).size).toBe(SAMPLE_FOODS.length)
  })
})
