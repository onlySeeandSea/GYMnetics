import { describe, expect, it } from 'vitest'
import { hydrationTarget } from '../hydration'
import { trendLine, weeklyRate } from '../progress'

describe('hydrationTarget', () => {
  it('adds base, exercise and climate components', () => {
    const t = hydrationTarget({ weightKg: 70, exerciseMinutes: 60, sweatRate: 'average', climate: 'hot_humid', fluidRestricted: false })
    expect(t.targetMl).toBe(70 * 35 + 600 + 500)
  })
  it('never sets an automatic target under a medical fluid restriction', () => {
    expect(hydrationTarget({ weightKg: 70, exerciseMinutes: 60, sweatRate: 'high', climate: 'hot_humid', fluidRestricted: true }).targetMl).toBeNull()
    expect(hydrationTarget({ weightKg: 70, exerciseMinutes: 60, sweatRate: 'high', climate: 'hot_humid', fluidRestricted: true, restrictionMl: 1500 }).targetMl).toBe(1500)
  })
})

describe('weight trend', () => {
  it('computes weekly rate by linear regression', () => {
    const pts = Array.from({ length: 15 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, kg: 80 - i * 0.1 }))
    expect(weeklyRate(pts)).toBeCloseTo(-0.7, 5)
  })
  it('trend smooths a single spike', () => {
    const pts = [80, 80, 80, 83, 80].map((kg, i) => ({ date: `2026-01-0${i + 1}`, kg }))
    const t = trendLine(pts)
    expect(t[3].trend).toBeLessThan(80.5)
  })
})
