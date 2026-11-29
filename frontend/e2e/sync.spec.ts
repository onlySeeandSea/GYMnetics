import { expect, test } from '@playwright/test'

// Runs against the real FastAPI backend (Vite proxies /api). Desktop only.
test('account sync restores data on a second device', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough for the sync journey')
  const email = `e2e-${Date.now()}@example.com`
  const password = 'discipline-123'

  // Device A: onboard, log data, create account
  const a = await browser.newContext()
  const pa = await a.newPage()
  const errors: string[] = []
  pa.on('pageerror', (e) => errors.push(e.message))
  await pa.goto('/')
  await pa.getByLabel('Age (years)').fill('31')
  await pa.getByLabel('Current weight (kg)').fill('81')
  for (let i = 0; i < 3; i++) await pa.getByRole('button', { name: /continue/i }).click()
  await pa.getByRole('button', { name: /start gymnetics/i }).click()
  await pa.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration' }).click()
  await pa.getByRole('button', { name: '750 ml' }).click()
  await pa.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account & sync' }).click()
  await pa.getByRole('tab', { name: 'Create account' }).click()
  await pa.getByLabel('Email').fill(email)
  await pa.getByLabel('Password').fill(password)
  await pa.getByRole('button', { name: 'Create account' }).last().click()
  await expect(pa.getByText('Signed in')).toBeVisible()
  await expect(pa.getByRole('status').filter({ hasText: /Synced/ }).first()).toBeVisible()
  expect(errors).toEqual([])

  // Device B: fresh browser, sign in from onboarding
  const b = await browser.newContext()
  const pb = await b.newPage()
  await pb.goto('/')
  await pb.getByRole('link', { name: 'Sign in' }).click()
  await pb.getByLabel('Email').fill(email)
  await pb.getByLabel('Password').fill(password)
  await pb.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(pb.getByRole('heading', { name: /Discipline is the/i })).toBeVisible()
  await pb.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration' }).click()
  await expect(pb.getByText('0.75 L')).toBeVisible()
  await pb.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Body analysis' }).click()
  await expect(pb.getByLabel('Current weight (kg)')).toHaveValue('81')

  // Delete on B propagates to A
  await pb.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration' }).click()
  await pb.getByRole('button', { name: 'Remove entry' }).click()
  await pb.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account & sync' }).click()
  await pb.getByRole('button', { name: 'Sync now' }).click()
  await expect(pb.getByRole('status').filter({ hasText: /Synced/ }).first()).toBeVisible()
  await pa.getByRole('button', { name: 'Sync now' }).click()
  await expect(pa.getByRole('status').filter({ hasText: /Synced/ }).first()).toBeVisible()
  await pa.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Hydration' }).click()
  await expect(pa.getByText('0.00 L')).toBeVisible()

  // Wrong password is rejected with a clear message
  const c = await browser.newContext()
  const pc = await c.newPage()
  await pc.goto('/#/signin')
  await pc.getByLabel('Email').fill(email)
  await pc.getByLabel('Password').fill('wrong-password')
  await pc.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(pc.getByRole('alert')).toHaveText('Incorrect email or password.')
})
