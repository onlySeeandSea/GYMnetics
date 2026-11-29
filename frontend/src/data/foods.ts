import type { Food, NutrientValues } from '@/domain/nutrients'
import type { SourceInfo } from '@/domain/types'

/**
 * PROTOTYPE SAMPLE FOOD DATASET — ILLUSTRATIVE VALUES.
 *
 * Values are approximate, per 100 g, modelled on USDA FoodData Central (SR Legacy) entries for
 * similar foods. They have NOT been verified record-by-record. Fields left out are unknown and
 * shown as "no data", never as zero. Filipino dishes are rough estimates pending verification
 * against the FNRI Philippine Food Composition Tables.
 *
 * Replace with the USDA / Open Food Facts / Filipino database adapters (backend) before relying
 * on these numbers.
 */

const USDA_LIKE: SourceInfo = {
  origin: 'illustrative',
  label: 'Illustrative · approximated from USDA FoodData Central SR Legacy, not verified',
  verifiedAt: null,
}
const PH_ESTIMATE: SourceInfo = {
  origin: 'illustrative',
  label: 'Illustrative estimate · FNRI Philippine FCT verification pending',
  verifiedAt: null,
}

const n = (v: NutrientValues) => v

export const SAMPLE_FOODS: Food[] = [
  {
    id: 'rice-white', name: 'White rice, cooked', localName: 'Kanin', category: 'grain',
    per100g: n({ kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, satFat: 0.08, unsatFat: 0.17, fiber: 0.4, sugar: 0.05, vitB1: 0.02, vitB3: 0.4, vitB6: 0.09, iron: 0.2, magnesium: 12, potassium: 35, zinc: 0.49, sodium: 1, phosphorus: 43, selenium: 7.5, folate: 3, calcium: 10, choline: 2.1 }),
    servings: [{ label: '1 cup (158 g)', grams: 158 }, { label: '½ cup (79 g)', grams: 79 }, { label: '1 rice cup / takal (~186 g)', grams: 186 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'staple'], costTier: 'low',
  },
  {
    id: 'rice-brown', name: 'Brown rice, cooked', localName: 'Pinawa', category: 'grain',
    per100g: n({ kcal: 123, protein: 2.7, carbs: 25.6, fat: 0.97, satFat: 0.26, unsatFat: 0.6, fiber: 1.6, sugar: 0.24, vitB1: 0.18, vitB3: 2.6, vitB6: 0.12, iron: 0.56, magnesium: 39, potassium: 86, zinc: 0.71, sodium: 4, phosphorus: 103, selenium: 5.8, folate: 9, calcium: 3 }),
    servings: [{ label: '1 cup (195 g)', grams: 195 }, { label: '½ cup (98 g)', grams: 98 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian'], costTier: 'low',
  },
  {
    id: 'egg-boiled', name: 'Egg, whole, hard-boiled', localName: 'Itlog', category: 'protein',
    per100g: n({ kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6, satFat: 3.3, unsatFat: 5.5, fiber: 0, sugar: 1.1, vitA: 149, vitB2: 0.51, vitB6: 0.12, vitB12: 1.1, vitD: 2.2, vitE: 1.0, calcium: 50, iron: 1.2, magnesium: 10, potassium: 126, zinc: 1.05, sodium: 124, phosphorus: 172, selenium: 30.8, folate: 44, choline: 294 }),
    servings: [{ label: '1 large egg (50 g)', grams: 50 }, { label: '2 large eggs (100 g)', grams: 100 }],
    source: USDA_LIKE, allergens: ['egg'], tags: ['vegetarian', 'animal_product'], costTier: 'low',
  },
  {
    id: 'chicken-breast', name: 'Chicken breast, skinless, roasted', localName: 'Dibdib ng manok', category: 'protein',
    per100g: n({ kcal: 165, protein: 31, carbs: 0, fat: 3.6, satFat: 1.0, unsatFat: 2.2, fiber: 0, sugar: 0, vitB3: 13.7, vitB6: 0.6, vitB12: 0.34, iron: 1.04, magnesium: 29, potassium: 256, zinc: 1.0, sodium: 74, phosphorus: 228, selenium: 27.6, choline: 85, calcium: 15 }),
    servings: [{ label: '1 palm-size piece (120 g)', grams: 120 }, { label: '100 g', grams: 100 }, { label: '½ breast (86 g)', grams: 86 }],
    source: USDA_LIKE, allergens: [], tags: ['meat', 'animal_product'], costTier: 'medium',
  },
  {
    id: 'bangus', name: 'Milkfish, cooked', localName: 'Bangus', category: 'protein',
    per100g: n({ kcal: 190, protein: 26.8, carbs: 0, fat: 8.6, fiber: 0, sugar: 0 }),
    servings: [{ label: '1 medium slice (100 g)', grams: 100 }, { label: '½ fish, deboned (150 g)', grams: 150 }],
    source: PH_ESTIMATE, allergens: ['fish'], tags: ['fish', 'animal_product', 'filipino'], costTier: 'medium',
  },
  {
    id: 'tilapia', name: 'Tilapia, cooked (dry heat)', localName: 'Tilapya', category: 'protein',
    per100g: n({ kcal: 128, protein: 26.2, carbs: 0, fat: 2.65, satFat: 0.94, unsatFat: 1.6, fiber: 0, sugar: 0, vitB3: 4.7, vitB12: 1.86, vitD: 3.7, potassium: 380, sodium: 56, phosphorus: 204, selenium: 54.4, magnesium: 34, iron: 0.69, zinc: 0.41, calcium: 14 }),
    servings: [{ label: '1 fillet (87 g)', grams: 87 }, { label: '1 whole small fish, edible part (150 g)', grams: 150 }],
    source: USDA_LIKE, allergens: ['fish'], tags: ['fish', 'animal_product'], costTier: 'low',
  },
  {
    id: 'monggo', name: 'Mung beans, boiled', localName: 'Monggo', category: 'legume',
    per100g: n({ kcal: 105, protein: 7.0, carbs: 19.2, fat: 0.38, satFat: 0.12, unsatFat: 0.2, fiber: 7.6, sugar: 2.0, vitB1: 0.16, vitB6: 0.07, folate: 159, iron: 1.4, magnesium: 48, potassium: 266, phosphorus: 99, zinc: 0.84, calcium: 27, sodium: 2, vitK: 2.7 }),
    servings: [{ label: '1 cup (202 g)', grams: 202 }, { label: '½ cup (101 g)', grams: 101 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'tofu-firm', name: 'Tofu, firm (calcium-set)', localName: 'Tokwa', category: 'protein',
    per100g: n({ kcal: 144, protein: 17.3, carbs: 2.8, fat: 8.7, satFat: 1.26, unsatFat: 6.8, fiber: 2.3, sugar: 0.6, calcium: 683, iron: 2.7, magnesium: 58, phosphorus: 190, potassium: 237, zinc: 1.6, sodium: 14, selenium: 17.4 }),
    servings: [{ label: '1 block (120 g)', grams: 120 }, { label: '½ block (60 g)', grams: 60 }],
    source: USDA_LIKE, allergens: ['soy'], tags: ['vegan', 'vegetarian'], costTier: 'low',
  },
  {
    id: 'malunggay', name: 'Moringa leaves, raw', localName: 'Malunggay', category: 'vegetable',
    per100g: n({ kcal: 64, protein: 9.4, carbs: 8.3, fat: 1.4, fiber: 2.0, vitA: 378, vitB2: 0.66, vitB6: 1.2, vitC: 51.7, calcium: 185, iron: 4.0, magnesium: 147, potassium: 337, phosphorus: 112, zinc: 0.6, sodium: 9, folate: 40 }),
    servings: [{ label: '1 cup chopped (21 g)', grams: 21 }, { label: 'Handful in soup (30 g)', grams: 30 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'kamote', name: 'Sweet potato, baked in skin', localName: 'Kamote', category: 'vegetable',
    per100g: n({ kcal: 90, protein: 2.0, carbs: 20.7, fat: 0.15, fiber: 3.3, sugar: 6.5, vitA: 961, vitB6: 0.29, vitC: 19.6, potassium: 475, magnesium: 27, calcium: 38, iron: 0.69, phosphorus: 54, sodium: 36, folate: 6 }),
    servings: [{ label: '1 medium (114 g)', grams: 114 }, { label: '1 cup cubed (200 g)', grams: 200 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'kangkong', name: 'Water spinach, raw', localName: 'Kangkong', category: 'vegetable',
    per100g: n({ kcal: 19, protein: 2.6, carbs: 3.1, fat: 0.2, fiber: 2.1, vitA: 315, vitC: 55, calcium: 77, iron: 1.67, magnesium: 71, potassium: 312, sodium: 113, folate: 57 }),
    servings: [{ label: '1 cup chopped (56 g)', grams: 56 }, { label: '1 serving cooked (100 g)', grams: 100 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'broccoli', name: 'Broccoli, boiled', category: 'vegetable',
    per100g: n({ kcal: 35, protein: 2.4, carbs: 7.2, fat: 0.4, fiber: 3.3, sugar: 1.4, vitC: 64.9, vitK: 141, vitA: 77, folate: 108, potassium: 293, calcium: 40, iron: 0.67, magnesium: 21 }),
    servings: [{ label: '1 cup (156 g)', grams: 156 }, { label: '½ cup (78 g)', grams: 78 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian'], costTier: 'medium',
  },
  {
    id: 'banana', name: 'Banana, raw', localName: 'Saging', category: 'fruit',
    per100g: n({ kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.33, fiber: 2.6, sugar: 12.2, vitB6: 0.37, vitC: 8.7, potassium: 358, magnesium: 27, folate: 20 }),
    servings: [{ label: '1 medium (118 g)', grams: 118 }, { label: '1 small lakatan (90 g)', grams: 90 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian'], costTier: 'low',
  },
  {
    id: 'mango', name: 'Mango, ripe', localName: 'Mangga', category: 'fruit',
    per100g: n({ kcal: 60, protein: 0.82, carbs: 15, fat: 0.38, fiber: 1.6, sugar: 13.7, vitA: 54, vitC: 36.4, vitE: 0.9, potassium: 168, folate: 43 }),
    servings: [{ label: '1 cup sliced (165 g)', grams: 165 }, { label: '½ mango (100 g)', grams: 100 }],
    source: USDA_LIKE, allergens: [], tags: ['vegan', 'vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'oats', name: 'Oats, rolled, dry', category: 'grain',
    per100g: n({ kcal: 379, protein: 13.2, carbs: 67.7, fat: 6.5, satFat: 1.1, unsatFat: 4.3, fiber: 10.1, sugar: 1.0, vitB1: 0.46, iron: 4.25, magnesium: 138, phosphorus: 410, zinc: 3.6, potassium: 362, sodium: 6, selenium: 28.9 }),
    servings: [{ label: '½ cup dry (40 g)', grams: 40 }, { label: '1 cup dry (80 g)', grams: 80 }],
    source: USDA_LIKE, allergens: ['gluten'], tags: ['vegan', 'vegetarian'], costTier: 'medium',
  },
  {
    id: 'milk-whole', name: 'Milk, whole', localName: 'Gatas', category: 'dairy',
    per100g: n({ kcal: 61, protein: 3.15, carbs: 4.8, fat: 3.25, satFat: 1.86, unsatFat: 0.95, fiber: 0, sugar: 5.05, calcium: 113, vitD: 1.3, vitB12: 0.45, vitB2: 0.17, potassium: 132, phosphorus: 84, sodium: 43 }),
    servings: [{ label: '1 cup (244 g)', grams: 244 }, { label: '½ cup (122 g)', grams: 122 }],
    source: USDA_LIKE, allergens: ['dairy'], tags: ['vegetarian', 'animal_product'], costTier: 'medium',
  },
  {
    id: 'peanut-butter', name: 'Peanut butter, smooth', category: 'fat',
    per100g: n({ kcal: 588, protein: 25, carbs: 20, fat: 50, satFat: 10.3, unsatFat: 37.3, fiber: 6, sugar: 9.2, vitB3: 13.1, vitE: 9.0, magnesium: 154, potassium: 649, phosphorus: 358, zinc: 2.5, sodium: 459 }),
    servings: [{ label: '1 tbsp (16 g)', grams: 16 }, { label: '2 tbsp (32 g)', grams: 32 }],
    source: USDA_LIKE, allergens: ['peanut'], tags: ['vegan', 'vegetarian'], costTier: 'medium',
  },
  {
    id: 'pandesal', name: 'Pandesal (bread roll)', localName: 'Pandesal', category: 'grain',
    per100g: n({ kcal: 290, protein: 8.9, carbs: 53, fat: 4.5, fiber: 2.3 }),
    servings: [{ label: '1 piece (~30 g)', grams: 30 }, { label: '3 pieces (~90 g)', grams: 90 }],
    source: PH_ESTIMATE, allergens: ['gluten'], tags: ['vegetarian', 'filipino'], costTier: 'low',
  },
  {
    id: 'chicken-adobo', name: 'Chicken adobo (home-style)', localName: 'Adobong manok', category: 'dish',
    per100g: n({ kcal: 210, protein: 20, carbs: 3, fat: 13, sodium: 650 }),
    servings: [{ label: '1 serving (150 g)', grams: 150 }, { label: '1 piece with sauce (100 g)', grams: 100 }],
    source: PH_ESTIMATE, allergens: ['soy'], tags: ['meat', 'animal_product', 'filipino'], costTier: 'medium',
  },
  {
    id: 'pork-sinigang', name: 'Pork sinigang', localName: 'Sinigang na baboy', category: 'dish',
    per100g: n({ kcal: 75, protein: 6, carbs: 3, fat: 4.3 }),
    servings: [{ label: '1 bowl (350 g)', grams: 350 }],
    source: PH_ESTIMATE, allergens: [], tags: ['meat', 'animal_product', 'contains_pork', 'filipino'], costTier: 'medium',
  },
  {
    id: 'greek-yogurt', name: 'Greek yogurt, plain, nonfat', category: 'dairy',
    per100g: n({ kcal: 59, protein: 10.2, carbs: 3.6, fat: 0.39, satFat: 0.12, fiber: 0, sugar: 3.2, calcium: 110, vitB12: 0.75, potassium: 141, phosphorus: 135, sodium: 36, selenium: 9.7 }),
    servings: [{ label: '1 cup (227 g)', grams: 227 }, { label: '½ cup (113 g)', grams: 113 }],
    source: USDA_LIKE, allergens: ['dairy'], tags: ['vegetarian', 'animal_product'], costTier: 'high',
  },
]

export const ALLERGEN_OPTIONS = ['egg', 'fish', 'shellfish', 'soy', 'dairy', 'gluten', 'peanut', 'tree_nut']
export const RESTRICTION_OPTIONS = [
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'pescatarian', label: 'Pescatarian' },
  { id: 'no_pork', label: 'No pork' },
]
