import { describe, expect, it } from 'vitest'
import { matchFoods, tokens } from '../foodMatch'
import { SAMPLE_FOODS } from '@/data/foods'

const ids = (item: { name: string; localName?: string }) => matchFoods(item, SAMPLE_FOODS).map((f) => f.id)

describe('matching recognised foods to food records', () => {
  it('ignores filler words and accents', () => {
    expect(tokens('White rice, cooked')).toEqual(['white', 'rice'])
    expect(tokens('Sinigang na baboy')).toEqual(['sinigang', 'baboy'])
  })
  it('puts the closest record first', () => {
    expect(ids({ name: 'white rice, cooked', localName: 'kanin' })[0]).toBe('rice-white')
    expect(ids({ name: 'chicken adobo', localName: 'adobong manok' })[0]).toBe('chicken-adobo')
  })
  it('uses the local name when the English name differs', () => {
    expect(ids({ name: 'boiled mung bean stew', localName: 'monggo' })).toContain('monggo')
    expect(ids({ name: 'pork sour soup', localName: 'sinigang na baboy' })[0]).toBe('pork-sinigang')
  })
  it('finds partial matches but not unrelated foods', () => {
    expect(ids({ name: 'fried tilapia' })).toEqual(['tilapia'])
    expect(ids({ name: 'beef caldereta', localName: 'kaldereta' })).toEqual([])
  })
})
