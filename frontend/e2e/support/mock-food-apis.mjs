// Local stand-in for USDA FoodData Central and Open Food Facts, used by e2e/food-databases.spec.ts.
// Start it, then run the backend with:
//   GYMNETICS_USDA_API_KEY=test GYMNETICS_USDA_BASE_URL=http://127.0.0.1:8787/fdc/v1 GYMNETICS_OFF_BASE_URL=http://127.0.0.1:8787
// Responses follow each API's documented shape. All names and numbers are made-up TEST FIXTURES.
import http from 'node:http'

const port = Number(process.env.MOCK_FOOD_PORT ?? 8787)
const usdaFood = {
  fdcId: 990001, description: 'E2E FIXTURE oats, dry', dataType: 'Foundation', foodCategory: 'Cereal Grains and Pasta',
  foodNutrients: [
    { nutrientNumber: '958', unitName: 'KCAL', value: 380 }, { nutrientNumber: '203', unitName: 'G', value: 13 },
    { nutrientNumber: '205', unitName: 'G', value: 68 }, { nutrientNumber: '204', unitName: 'G', value: 6.5 },
    { nutrientNumber: '291', unitName: 'G', value: 10 }, { nutrientNumber: '303', unitName: 'MG', value: 4.2 },
  ],
}
const offProduct = {
  code: '4006381333931', product_name: 'E2E FIXTURE peanut crackers', brands: 'Fixture Foods', serving_size: '4 pieces (28 g)', serving_quantity: 28,
  allergens_tags: ['en:gluten', 'en:peanuts'], ingredients_text: 'wheat, peanuts', categories_tags: ['en:snacks'],
  nutriments: { 'energy-kcal_100g': 480, proteins_100g: 12, carbohydrates_100g: 60, fat_100g: 21, sodium_100g: 0.6 },
}
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }

http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`)
  if (url.pathname === '/fdc/v1/foods/search') return json(res, 200, { totalHits: 1, foods: url.searchParams.get('query')?.includes('oat') ? [usdaFood] : [] })
  if (url.pathname === `/api/v2/product/${offProduct.code}.json`) return json(res, 200, { status: 1, product: offProduct })
  if (url.pathname.startsWith('/api/v2/product/')) return json(res, 404, { status: 0, status_verbose: 'product not found' })
  if (url.pathname === '/cgi/search.pl') return json(res, 200, { count: 0, products: [] })
  json(res, 404, {})
}).listen(port, '127.0.0.1', () => console.log(`mock food APIs on http://127.0.0.1:${port}`))
