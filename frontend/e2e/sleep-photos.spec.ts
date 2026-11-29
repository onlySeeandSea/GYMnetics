import { expect, test } from '@playwright/test'

// 30x40 px red PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAALElEQVR4nO3MMQEAAAQAMATRP4pYUnBtAZbTHTfq6FWr1Wq1Wq1Wq9Vq9WO9t2oBVER6kR4AAAAASUVORK5CYII=', 'base64')

test('sleep logging and private progress photos', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByLabel('Age (years)').fill('34')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Sleep' }).click()
  await page.getByLabel('Went to sleep').fill('23:45')
  await page.getByLabel('Woke up', { exact: true }).fill('07:15')
  await page.getByRole('button', { name: 'Great' }).click()
  await page.getByRole('button', { name: /Save night/ }).click()
  await expect(page.getByRole('status')).toContainText('Logged 7 h 30 min')
  await expect(page.getByText('23:45–07:15')).toBeVisible()

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Progress' }).click()
  await page.getByLabel('Add progress photo').setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByRole('img', { name: /front photo from/ })).toBeVisible()
  // Stored in IndexedDB as a re-encoded JPEG, not in the synced app store.
  const stored = await page.evaluate(() => new Promise<string[]>((resolve) => {
    const req = indexedDB.open('gymnetics-photos')
    req.onsuccess = () => {
      const all = req.result.transaction('photos').objectStore('photos').getAll()
      all.onsuccess = () => resolve(all.result.map((p: { blob: Blob }) => p.blob.type))
    }
  }))
  expect(stored).toEqual(['image/jpeg'])
  expect(await page.evaluate(() => localStorage.getItem('gymnetics:v1') ?? '')).not.toContain('front')
  await page.reload()
  await expect(page.getByRole('img', { name: /front photo from/ })).toBeVisible()
  expect(errors).toEqual([])
})
