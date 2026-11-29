import { expect, test } from '@playwright/test'

// Web reminders while the app is open: fake clock, stubbed Notification to capture what would be shown. Desktop only.
test('lunch reminder fires once at lunch time after reminders are turned on', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  await page.clock.install({ time: new Date(2026, 10, 30, 11, 50) })
  await page.addInitScript(() => {
    const shown: string[] = []
    ;(window as unknown as { __shown: string[] }).__shown = shown
    class N {
      static permission = 'default'
      static async requestPermission() { N.permission = 'granted'; return 'granted' }
      onclick = null
      constructor(title: string) { shown.push(title) }
      close() {}
    }
    ;(window as unknown as { Notification: unknown }).Notification = N
  })
  await page.goto('/')
  await page.getByLabel('Age (years)').fill('30')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Personalization' }).click()
  await page.getByRole('button', { name: /Turn on reminders/ }).click()
  await expect(page.getByText('Reminders are on for this device.')).toBeVisible()
  await expect(page.getByText('Lunch time').first()).toBeVisible() // "Coming up" list

  await page.clock.runFor('12:00') // 12 minutes → 12:02
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)).toContain('Lunch time')
  const count = await page.evaluate(() => (window as unknown as { __shown: string[] }).__shown.filter((t) => t === 'Lunch time').length)
  expect(count).toBe(1)
})
