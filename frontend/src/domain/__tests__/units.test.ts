import { describe, expect, it } from 'vitest'
import { cmToFtIn, formatHeight, formatWeight, formatWeightDelta, ftInToCm, showLength, showWeight, toCm, toKg } from '../units'

describe('units', () => {
  it('converts weights both ways without drifting', () => {
    expect(showWeight(100, 'lb')).toBe(220.5)
    expect(showWeight(toKg(135, 'lb'), 'lb')).toBe(135)
    expect(showWeight(toKg(45, 'lb'), 'lb')).toBe(45)
    expect(toKg(80, 'kg')).toBe(80)
    expect(formatWeight(70, 'kg')).toBe('70 kg')
    expect(formatWeight(null, 'lb')).toBe('—')
    expect(formatWeightDelta(-0.5, 'lb', 2)).toBe('-1.10')
  })
  it('handles height in feet and inches', () => {
    expect(cmToFtIn(175)).toEqual({ ft: 5, inch: 9 })
    expect(cmToFtIn(182.88)).toEqual({ ft: 6, inch: 0 })
    expect(cmToFtIn(ftInToCm(5, 11))).toEqual({ ft: 5, inch: 11 })
    expect(formatHeight(175, 'in')).toBe('5 ft 9 in')
    expect(formatHeight(175.4, 'cm')).toBe('175 cm')
    expect(showLength(toCm(32, 'in'), 'in')).toBe(32)
  })
})

describe('kgTextIn', () => {
  it('converts kg amounts inside rule messages', async () => {
    const { kgTextIn } = await import('../units')
    expect(kgTextIn('All sets hit 12 reps. Try 62.5 kg next session.', 'lb')).toBe('All sets hit 12 reps. Try 137.8 lb next session.')
    expect(kgTextIn('Try 60 kg.', 'kg')).toBe('Try 60 kg.')
  })
})
