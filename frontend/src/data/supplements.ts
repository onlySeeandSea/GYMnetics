import type { NutrientValues } from '@/domain/nutrients'

/**
 * Supplement presets. Nutrient amounts are PER SERVING and are typical label values,
 * included only as editable starting points — always enter the values on your product's label.
 * GYMnetics does not prescribe supplements or suggest dosages.
 */
export interface SupplementPreset {
  id: string
  name: string
  servingLabel: string
  perServing: NutrientValues
}

export const SUPPLEMENT_PRESETS: SupplementPreset[] = [
  { id: 'whey', name: 'Whey protein', servingLabel: '1 scoop (30 g)', perServing: { kcal: 120, protein: 24, carbs: 3, fat: 1.5, sugar: 2, calcium: 120, sodium: 50 } },
  { id: 'creatine', name: 'Creatine monohydrate', servingLabel: '1 scoop (5 g)', perServing: {} },
  { id: 'fish-oil', name: 'Fish oil', servingLabel: '1 softgel (1 g)', perServing: { kcal: 9, fat: 1 } },
  { id: 'magnesium', name: 'Magnesium', servingLabel: '1 tablet', perServing: { magnesium: 200 } },
  { id: 'vitamin-d', name: 'Vitamin D3', servingLabel: '1 softgel (1000 IU)', perServing: { vitD: 25 } },
  { id: 'vitamin-c', name: 'Vitamin C', servingLabel: '1 tablet', perServing: { vitC: 500 } },
  { id: 'multivitamin', name: 'Multivitamin', servingLabel: '1 tablet', perServing: { vitA: 900, vitC: 90, vitD: 20, vitE: 15, vitB6: 1.7, vitB12: 2.4, zinc: 11, folate: 400 } },
  { id: 'custom', name: 'Custom supplement', servingLabel: '1 serving', perServing: {} },
]
