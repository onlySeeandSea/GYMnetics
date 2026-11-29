import { expect, test } from '@playwright/test'

// Against the real backend, which has no AI key in tests: the nav hides the assistant, and its page (opened by URL)
// must say so and send nothing.
test('assistant explains when it is not set up, and needs an account first', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByLabel('Age (years)').fill('29')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /start gymnetics/i }).click()

  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Assistant' })).toHaveCount(0)
  await page.goto('/#/assistant')
  await expect(page.getByText(/needs an account/)).toBeVisible()

  await nav.getByRole('link', { name: 'Account & sync' }).click()
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Email').fill(`ai-${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('discipline-123')
  await page.getByRole('button', { name: 'Create account' }).last().click()
  await expect(page.getByText('Signed in')).toBeVisible()

  const chat = page.waitForRequest('**/api/assistant/chat', { timeout: 1500 }).then(() => true, () => false)
  await page.goto('/#/assistant')
  await expect(page.getByText(/isn't set up on this server yet/)).toBeVisible()
  expect(await chat).toBe(false)
  expect(errors).toEqual([])
})
