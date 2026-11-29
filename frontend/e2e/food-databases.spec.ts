import { expect, test } from '@playwright/test'

// Runs against the real backend wired to e2e/support/mock-food-apis.mjs (see that file for the env vars). Desktop only.
test('database search and barcode lookup log foods with their source', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough for this journey')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByLabel('Age (years)').fill('29')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Nutrition' }).click()
  await page.getByRole('button', { name: 'Add food' }).first().click()

  // Online search: USDA result goes through the backend, gets cached, and logs with its USDA source.
  await page.getByLabel('Search foods').fill('oats')
  await page.getByRole('button', { name: /Search USDA & Open Food Facts/ }).click()
  const results = page.getByRole('list', { name: 'Database results' })
  await results.getByText('E2E FIXTURE oats, dry').click()
  await expect(page.getByText('This record has no allergen information.')).toBeVisible()
  await expect(page.getByText(/Source: USDA FoodData Central, Foundation, FDC ID 990001/)).toBeVisible()
  await page.getByRole('button', { name: /^Log 100 g/ }).click()
  await expect(page.getByRole('button', { name: 'Remove E2E FIXTURE oats, dry' })).toBeVisible()

  // Barcode: Open Food Facts product with allergens. The add-food panel is still open.
  await page.getByRole('button', { name: 'Barcode', exact: true }).click()
  await page.getByLabel('Barcode').fill('4006381333931')
  await page.getByRole('button', { name: /Look up/ }).click()
  await expect(page.getByText('gluten, peanut')).toBeVisible()
  await expect(page.getByText(/crowd-sourced\. Check values/)).toBeVisible()
  await page.getByRole('button', { name: /^Log 28 g/ }).click()
  await expect(page.getByRole('button', { name: 'Remove E2E FIXTURE peanut crackers (Fixture Foods)' })).toBeVisible()

  // Unknown barcode
  await page.getByLabel('Barcode').fill('036000291452')
  await page.getByRole('button', { name: /Look up/ }).click()
  await expect(page.getByRole('alert')).toContainText('No product found')
  expect(errors).toEqual([])
})
