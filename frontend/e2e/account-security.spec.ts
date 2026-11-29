import { expect, test, type Browser } from '@playwright/test'

// Against the real backend. Desktop only.
async function onboardAndRegister(browser: Browser, email: string, password: string) {
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  await p.goto('/')
  await p.getByLabel('Age (years)').fill('27')
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: /continue/i }).click()
  await p.getByRole('button', { name: /start gymnetics/i }).click()
  await p.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account & sync' }).click()
  await p.getByRole('tab', { name: 'Create account' }).click()
  await p.getByLabel('Email').fill(email)
  await p.getByLabel('Password', { exact: true }).fill(password)
  await p.getByRole('button', { name: 'Create account' }).last().click()
  await expect(p.getByText('Signed in')).toBeVisible()
  return p
}

test('changing the password signs other devices out, this one stays in', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'one viewport is enough')
  const email = `sec-${Date.now()}@example.com`
  const a = await onboardAndRegister(browser, email, 'first-password-1')

  // Device B signs in
  const pb = await (await browser.newContext()).newPage()
  await pb.goto('/#/signin')
  await pb.getByLabel('Email').fill(email)
  await pb.getByLabel('Password').fill('first-password-1')
  await pb.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(pb.getByRole('heading', { name: /Discipline is the/i })).toBeVisible()

  // A changes the password
  await a.getByLabel('Current password').fill('first-password-1')
  await a.getByLabel('New password', { exact: true }).fill('second-password-2')
  await a.getByLabel('Repeat new password').fill('second-password-2')
  await a.getByRole('button', { name: 'Change password' }).click()
  await expect(a.getByText('Password changed. Your other devices have been signed out.')).toBeVisible()
  await a.getByRole('button', { name: 'Sync now' }).click()
  await expect(a.getByRole('status').filter({ hasText: /Synced/ }).first()).toBeVisible()

  // B's next sync finds it was signed out, and keeps its data
  await pb.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account & sync' }).click()
  await expect(pb.getByText(/You were signed out/)).toBeVisible({ timeout: 15_000 })
  await expect(pb.getByRole('tab', { name: 'Create account' })).toBeVisible()

  // Old password no longer works; new one does
  await pb.getByLabel('Email').fill(email)
  await pb.getByLabel('Password').fill('first-password-1')
  await pb.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(pb.getByRole('alert')).toHaveText('Incorrect email or password.')
  await pb.getByLabel('Password').fill('second-password-2')
  await pb.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(pb.getByText('Signed in')).toBeVisible()
})
