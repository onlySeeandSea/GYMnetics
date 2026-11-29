import { expect, test } from '@playwright/test'

// Needs a production build served by `npm run preview` (http://127.0.0.1:4173), because the service worker
// is only registered in production builds. Desktop only.
const PREVIEW = process.env.E2E_PREVIEW_URL ?? 'http://127.0.0.1:4173'

test('production build installs a service worker and opens offline', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  const reachable = await page.request.get(PREVIEW).then((r) => r.ok()).catch(() => false)
  test.skip(!reachable, `no preview server at ${PREVIEW}`)

  await page.goto(PREVIEW + '/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload() // now controlled by the service worker
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const manifest = await page.request.get(PREVIEW + '/manifest.webmanifest').then((r) => r.json())
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)

  await page.getByLabel('Age (years)').fill('33')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Discipline is the/i)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Discipline is the/i)
  await page.goto(PREVIEW + '/#/hydration')
  await expect(page.getByRole('heading', { name: 'Hydration' })).toBeVisible()
  await context.setOffline(false)
})
