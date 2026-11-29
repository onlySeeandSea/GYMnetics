import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('download a backup, wipe the device, restore it from onboarding', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto('/')
  await page.getByLabel('Age (years)').fill('41')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration', exact: true }).click()
  await page.getByRole('button', { name: '500 ml' }).click()
  await expect(page.getByText('0.50 L')).toBeVisible()

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Personalization', exact: true }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()])
  expect(download.suggestedFilename()).toMatch(/^gymnetics-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await download.path()
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup).toMatchObject({ app: 'gymnetics', format: 1 })
  expect(backup.collections.waterLogs).toHaveLength(1)

  await page.getByRole('button', { name: 'Delete all my data' }).click()
  await page.getByRole('button', { name: 'Permanently delete everything' }).click()
  await page.goto('/')
  await expect(page).toHaveURL(/onboarding/)

  // A file that isn't a backup is refused with a reason.
  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  await expect(page.getByRole('status')).toContainText("isn't a GYMnetics backup")

  await page.getByLabel('Backup file').setInputFiles(file)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Discipline is the/i)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration', exact: true }).click()
  await expect(page.getByText('0.50 L')).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Body analysis', exact: true }).click()
  await expect(page.getByLabel('Age (years)')).toHaveValue('41')
  expect(errors).toEqual([])
})
