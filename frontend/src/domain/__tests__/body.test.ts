import { describe, expect, it } from 'vitest'
import { calculateTargets, mifflinStJeor, tdee, validateProfile, ValidationError } from '../body'
import type { BodyProfile } from '../types'

const base: BodyProfile = { name: '', age: 25, sex: 'male', heightCm: 175, weightKg: 75, targetWeightKg: 72, activityLevel: 'moderate', trainingDaysPerWeek: 4, experience: 'intermediate', goal: 'maintenance', bodyFatPct: null }

describe('Mifflin-St Jeor BMR', () => {
  it('matches the published equation for a male', () => {
    // 10*75 + 6.25*175 - 5*25 + 5 = 750 + 1093.75 - 125 + 5
    expect(mifflinStJeor(75, 175, 25, 'male')).toBeCloseTo(1723.75, 2)
  })
  it('matches the published equation for a female', () => {
    // 10*60 + 6.25*165 - 5*30 - 161 = 600 + 1031.25 - 150 - 161
    expect(mifflinStJeor(60, 165, 30, 'female')).toBeCloseTo(1320.25, 2)
  })
  it('male and female differ by exactly 166 kcal', () => {
    expect(mifflinStJeor(70, 170, 40, 'male') - mifflinStJeor(70, 170, 40, 'female')).toBeCloseTo(166, 6)
  })
})

describe('TDEE', () => {
  it('applies activity factors', () => {
    expect(tdee(1000, 'sedentary')).toBeCloseTo(1200)
    expect(tdee(1000, 'moderate')).toBeCloseTo(1550)
    expect(tdee(1000, 'extra')).toBeCloseTo(1900)
  })
})

describe('calculateTargets', () => {
  it('maintenance: calories equal TDEE and macros add up to the calorie target', () => {
    const t = calculateTargets(base)
    expect(t.bmr).toBe(1724)
    expect(t.tdee).toBe(Math.round(1723.75 * 1.55))
    expect(t.calorieTarget).toBe(t.tdee)
    expect(t.calorieDelta).toBe(0)
    expect(t.proteinG).toBe(Math.round(1.6 * 75))
    const kcalFromMacros = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9
    expect(Math.abs(kcalFromMacros - t.calorieTarget)).toBeLessThan(15) // rounding only
  })
  it('fat loss applies a 20% deficit and higher protein', () => {
    const t = calculateTargets({ ...base, goal: 'fat_loss' })
    expect(t.calorieTarget).toBe(Math.round(1723.75 * 1.55 * 0.8))
    expect(t.calorieDelta).toBeLessThan(0)
    expect(t.proteinG).toBe(Math.round(2.2 * 75))
  })
  it('muscle gain applies a 10% surplus', () => {
    const t = calculateTargets({ ...base, goal: 'muscle_gain' })
    expect(t.calorieTarget).toBe(Math.round(1723.75 * 1.55 * 1.1))
    expect(t.calorieDelta).toBeGreaterThan(0)
  })
  it('fiber is 14 g per 1000 kcal', () => {
    const t = calculateTargets(base)
    expect(t.fiberG).toBe(Math.round((t.calorieTarget / 1000) * 14))
  })
  it('enforces the 0.6 g/kg fat floor', () => {
    const t = calculateTargets({ ...base, sex: 'female', weightKg: 120, heightCm: 150, age: 70, activityLevel: 'sedentary', goal: 'fat_loss' })
    expect(t.fatG).toBeGreaterThanOrEqual(Math.round(0.6 * 120))
  })
  it('warns when the target falls below BMR or a safe floor', () => {
    const t = calculateTargets({ ...base, sex: 'female', weightKg: 45, heightCm: 150, age: 60, activityLevel: 'sedentary', goal: 'fat_loss' })
    expect(t.warnings.length).toBeGreaterThan(0)
  })
  it('recalculates when profile data changes', () => {
    const a = calculateTargets(base)
    const b = calculateTargets({ ...base, weightKg: 85 })
    expect(b.bmr - a.bmr).toBe(100)
  })
  it('rejects invalid input', () => {
    expect(validateProfile({ ...base, age: 5 })).toHaveLength(1)
    expect(() => calculateTargets({ ...base, heightCm: NaN })).toThrow(ValidationError)
    expect(() => calculateTargets({ ...base, trainingDaysPerWeek: 9 })).toThrow(ValidationError)
  })
})
