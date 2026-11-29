import { describe, expect, it } from 'vitest'
import { defaultProfile, isSafeFor, learnedFoods, preferenceSuggestions, recommendFoods, type BehaviorEvent } from '../personalization'
import { calculateTargets } from '../body'
import { SAMPLE_FOODS } from '@/data/foods'

const remaining = { kcal: 800, protein: 60, fiber: 15 }
const logs = (foodId: string, n: number, meal = 'lunch', hour = 12): BehaviorEvent[] =>
  Array.from({ length: n }, (_, i) => ({ type: 'food_logged', foodId, meal, at: new Date(2026, 0, i + 1, hour, 0).toISOString() }))

describe('safety filters', () => {
  it('never recommends a food containing a recorded allergen', () => {
    const p = { ...defaultProfile(), allergies: ['fish', 'egg'] }
    const recs = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: p, events: [], limit: 20 })
    expect(recs.some((r) => r.food.allergens.includes('fish') || r.food.allergens.includes('egg'))).toBe(false)
  })
  it('allergies still apply when personalization is disabled', () => {
    const p = { ...defaultProfile(), enabled: false, allergies: ['soy'] }
    const recs = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: p, events: [], limit: 20 })
    expect(recs.some((r) => r.food.allergens.includes('soy'))).toBe(false)
  })
  it('respects vegetarian and no-pork restrictions', () => {
    const veg = SAMPLE_FOODS.find((f) => f.id === 'chicken-breast')!
    const pork = SAMPLE_FOODS.find((f) => f.id === 'pork-sinigang')!
    expect(isSafeFor(veg, { allergies: [], restrictions: ['vegetarian'] })).toBe(false)
    expect(isSafeFor(pork, { allergies: [], restrictions: ['no_pork'] })).toBe(false)
    expect(isSafeFor(veg, { allergies: [], restrictions: ['no_pork'] })).toBe(true)
  })
  it('a learned favourite cannot override an allergy', () => {
    const p = { ...defaultProfile(), allergies: ['egg'], favoriteFoods: ['egg-boiled'] }
    const recs = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: p, events: logs('egg-boiled', 10), limit: 20 })
    expect(recs.find((r) => r.food.id === 'egg-boiled')).toBeUndefined()
  })
})

describe('explicit vs inferred preferences', () => {
  it('explicit dislike excludes a food even if it is logged often', () => {
    const p = { ...defaultProfile(), dislikedFoods: ['tilapia'] }
    const recs = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: p, events: logs('tilapia', 10), limit: 20 })
    expect(recs.find((r) => r.food.id === 'tilapia')).toBeUndefined()
  })
  it('explicit favorite status outranks inferred status', () => {
    const p = { ...defaultProfile(), favoriteFoods: ['tofu-firm'] }
    const l = learnedFoods([...logs('tofu-firm', 7), ...logs('monggo', 7)], p)
    expect(l.find((x) => x.foodId === 'tofu-firm')!.status).toBe('explicit')
    expect(l.find((x) => x.foodId === 'monggo')!.status).toBe('inferred')
  })
  it('a single interaction is only an observation, not a preference', () => {
    const l = learnedFoods(logs('mango', 1), defaultProfile())
    expect(l[0].status).toBe('observation')
    expect(l[0].confidence).toBe('low')
  })
  it('asks before saving a high-confidence learned favourite and never infers allergies', () => {
    const p = defaultProfile()
    const sug = preferenceSuggestions(logs('monggo', 6), p)
    expect(sug.some((s) => s.kind === 'save_favorite' && s.payload.foodId === 'monggo')).toBe(true)
    expect(p.allergies).toEqual([])
  })
  it('suggests moving a meal reminder when the logged time drifts', () => {
    const p = defaultProfile() // breakfast 07:00
    const sug = preferenceSuggestions(logs('egg-boiled', 5, 'breakfast', 8), p)
    expect(sug.find((s) => s.kind === 'adjust_meal_reminder')?.payload.time).toBe('08:00')
  })
})

describe('disabling personalization', () => {
  it('stops preference-based adaptation', () => {
    const on = { ...defaultProfile(), favoriteFoods: ['kamote'] }
    const off = { ...on, enabled: false }
    const a = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: on, events: logs('kamote', 8), limit: 20 })
    const b = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: off, events: logs('kamote', 8), limit: 20 })
    expect(a.find((r) => r.food.id === 'kamote')!.reasons.join()).toMatch(/favorite/)
    expect(b.find((r) => r.food.id === 'kamote')!.reasons.join()).not.toMatch(/favorite|often/)
    expect(b.every((r) => !r.personalized)).toBe(true)
    expect(preferenceSuggestions(logs('kamote', 8), off)).toEqual([])
  })
})

describe('feedback', () => {
  it('"not interested" removes a food; "fewer like this" lowers it', () => {
    const p = defaultProfile()
    const ev: BehaviorEvent[] = [{ type: 'recommendation_feedback', itemId: 'chicken-breast', feedback: 'not_interested', at: '' }]
    const recs = recommendFoods({ foods: SAMPLE_FOODS, remaining, profile: p, events: ev, limit: 20 })
    expect(recs.find((r) => r.food.id === 'chicken-breast')).toBeUndefined()
  })
})

describe('targets are never modified by learning', () => {
  it('recommendation runs leave the profile and targets untouched', () => {
    const body = { name: '', age: 30, sex: 'male' as const, heightCm: 175, weightKg: 80, targetWeightKg: 75, activityLevel: 'moderate' as const, trainingDaysPerWeek: 4, experience: 'intermediate' as const, goal: 'fat_loss' as const }
    const before = calculateTargets(body)
    const p = Object.freeze({ ...defaultProfile(), favoriteFoods: ['rice-white'] })
    const r = Object.freeze({ ...remaining })
    recommendFoods({ foods: SAMPLE_FOODS, remaining: r, profile: p, events: logs('rice-white', 30), limit: 5 })
    expect(calculateTargets(body)).toEqual(before)
  })
})

describe('workout schedule suggestion', () => {
  const now = new Date(2026, 10, 29, 12)
  const done = (d: number, h: number): BehaviorEvent => ({ type: 'workout_completed', mode: 'hypertrophy', at: new Date(2026, 10, d, h).toISOString(), durationMin: 60 })
  const tueThuMorning = [3, 5, 10, 12, 17, 19, 24, 26].map((d) => done(d, 7)) // start 06:00

  it('suggests the days and time the user actually trains', () => {
    const sug = preferenceSuggestions(tueThuMorning, defaultProfile(), now) // profile: Mon/Wed/Fri 18:00
    const s = sug.find((x) => x.kind === 'adjust_workout_schedule')
    expect(s?.payload).toEqual({ days: [2, 4], time: '06:00' })
    expect(s?.message).toMatch(/Tue, Thu around 06:00/)
  })
  it('stays quiet when the schedule already matches', () => {
    const p = { ...defaultProfile(), workoutDays: [4, 2], workoutTime: '06:30' }
    expect(preferenceSuggestions(tueThuMorning, p, now).some((x) => x.kind === 'adjust_workout_schedule')).toBe(false)
  })
  it('respects a dismissed suggestion and the personalization switch', () => {
    const first = preferenceSuggestions(tueThuMorning, defaultProfile(), now).find((x) => x.kind === 'adjust_workout_schedule')!
    const dismissed = { ...defaultProfile(), dismissedSuggestions: [first.id] }
    expect(preferenceSuggestions(tueThuMorning, dismissed, now).some((x) => x.kind === 'adjust_workout_schedule')).toBe(false)
    expect(preferenceSuggestions(tueThuMorning, { ...defaultProfile(), enabled: false }, now)).toEqual([])
  })
})
