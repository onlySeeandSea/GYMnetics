// Exports the prototype sample food dataset from the frontend into the backend seed file,
// so both layers use identical records. Run: node scripts/export-foods.mjs
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { SAMPLE_FOODS } = await import(new URL('../frontend/src/data/foods.ts', import.meta.url))
const out = fileURLToPath(new URL('../backend/app/modules/nutrition/seed_foods.json', import.meta.url))
writeFileSync(out, JSON.stringify(SAMPLE_FOODS, null, 1) + '\n')
console.log(`Wrote ${SAMPLE_FOODS.length} foods to ${out}`)
