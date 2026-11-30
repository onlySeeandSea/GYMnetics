// Display units. Everything is stored in kilograms and centimetres; these helpers convert only for showing and typing,
// so switching units never changes logged data.

export type WeightUnit = 'kg' | 'lb'
export type LengthUnit = 'cm' | 'in'
export interface Units { weight: WeightUnit; length: LengthUnit }

export const DEFAULT_UNITS: Units = { weight: 'kg', length: 'cm' }
export const KG_PER_LB = 0.45359237
export const CM_PER_IN = 2.54

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits

/** kg → the user's unit, rounded for display (0.1 by default). */
export function showWeight(kg: number, unit: WeightUnit, digits = 1): number {
  return round(unit === 'lb' ? kg / KG_PER_LB : kg, digits)
}

/** A value typed in the user's unit → kg (not rounded, so 135 lb stays 135 lb when shown again). */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value * KG_PER_LB : value
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit, digits = 1): string {
  return kg == null || Number.isNaN(kg) ? '—' : `${showWeight(kg, unit, digits)} ${unit}`
}

/** Weekly rate or difference: same conversion, with a sign. */
export function formatWeightDelta(kg: number, unit: WeightUnit, digits = 1): string {
  const v = showWeight(kg, unit, digits)
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}`
}

export function showLength(cm: number, unit: LengthUnit, digits = 1): number {
  return round(unit === 'in' ? cm / CM_PER_IN : cm, digits)
}

export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'in' ? value * CM_PER_IN : value
}

/** Height in feet and whole inches (5 ft 9 in). 12 inches roll over into a foot. */
export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const total = Math.round(cm / CM_PER_IN)
  return { ft: Math.floor(total / 12), inch: total % 12 }
}

export function ftInToCm(ft: number, inch: number): number {
  return (ft * 12 + inch) * CM_PER_IN
}

export function formatHeight(cm: number, unit: LengthUnit): string {
  if (unit === 'cm') return `${Math.round(cm)} cm`
  const { ft, inch } = cmToFtIn(cm)
  return `${ft} ft ${inch} in`
}

/** Rewrites "62.5 kg" inside a sentence (from the training rules, which work in kg) into the user's unit. */
export function kgTextIn(text: string, unit: WeightUnit): string {
  if (unit === 'kg') return text
  return text.replace(/(-?\d+(?:\.\d+)?) kg\b/g, (_, n: string) => `${showWeight(Number(n), 'lb')} lb`)
}
