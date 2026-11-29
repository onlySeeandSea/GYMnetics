import { expect, test } from '@playwright/test'

test('core MVP journey works without console errors', async ({ page }, info) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  const mobile = info.project.name === 'mobile'
  const go = async (label: string) => {
    if (mobile && !['Dashboard', 'Nutrition', 'Scanner', 'Workouts', 'Progress'].includes(label)) {
      await page.getByRole('button', { name: 'More sections' }).click()
      await page.getByRole('dialog').getByRole('link', { name: label }).click()
    } else {
      await page.getByRole('navigation', { name: mobile ? 'Primary' : 'Main' }).getByRole('link', { name: label, exact: true }).click()
    }
  }

  await page.goto('/')
  await expect(page).toHaveURL(/onboarding/)
  await page.getByLabel('Name (optional)').fill('Juan')
  await page.getByLabel('Age (years)').fill('28')
  await page.getByLabel('Height (cm)').fill('172')
  await page.getByLabel('Current weight (kg)').fill('78')
  await page.getByLabel('Target weight (kg)').fill('72')
  await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /continue/i }).click()
  await page.getByRole('button', { name: /^Fat loss/ }).click()
  await page.getByRole('button', { name: /continue/i }).click()
  // 10*78 + 6.25*172 - 5*28 + 5 = 1720 → BMR
  await expect(page.getByText('1720', { exact: true })).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-onboarding.png`, fullPage: true })
  await page.getByRole('button', { name: /start gymnetics/i }).click()
  await expect(page.getByRole('heading', { name: /Discipline is the/i })).toBeVisible()

  await page.getByRole('button', { name: /load demo data/i }).click()
  await expect(page.getByText(/Demo records are mixed/)).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-dashboard.png`, fullPage: true })

  // Food logging
  await go('Nutrition')
  await page.getByRole('button', { name: 'Add food' }).first().click()
  await page.getByLabel('Search foods').fill('bangus')
  await page.getByRole('button', { name: /^Milkfish, cooked/ }).click()
  await page.getByRole('button', { name: /^Log \d+ g to/ }).click()
  await expect(page.getByRole('status')).toContainText('Milkfish')
  await expect(page.getByText('Milkfish, cooked').first()).toBeVisible()
  // No horizontal overflow with the add-food panel open
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await page.screenshot({ path: `test-results/${info.project.name}-nutrition.png`, fullPage: true })
  await page.getByRole('tab', { name: 'Micronutrients' }).click()
  await expect(page.getByText('Vitamin B12')).toBeVisible()

  // Workout logging + rest timer
  await go('Workouts')
  await page.getByRole('button', { name: /^Push/ }).click()
  await page.getByRole('button', { name: 'Complete set 1' }).first().click()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-workout.png`, fullPage: true })
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Workout history')).toBeVisible()
  const volume = page.getByRole('list', { name: 'Weekly sets per muscle' })
  await expect(volume).toBeVisible()
  await expect(volume.getByRole('listitem').filter({ hasText: 'Chest' })).not.toContainText(/^Chest0 sets/)
  await page.screenshot({ path: `test-results/${info.project.name}-history.png`, fullPage: true })

  // Scanner honesty
  await go('Scanner')
  await expect(page.getByText(/Use the photo as a reference while you pick each food/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Assistant' })).toHaveCount(0) // AI is off without a server key

  if (mobile) {
    // The More menu closes with Escape (and with the Android back button).
    await page.getByRole('button', { name: 'More sections' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  // Hydration
  await go('Hydration')
  await page.getByRole('button', { name: '500 ml' }).click()
  await expect(page.getByText('0.50 L')).toBeVisible()

  // Personalization + theme
  await go('Personalization')
  await page.getByRole('switch', { name: 'Adaptive personalization' }).uncheck()
  await expect(page.getByText('Off', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Switch to light theme/ }).first().click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await page.screenshot({ path: `test-results/${info.project.name}-personalization-light.png`, fullPage: true })

  await go('Progress')
  await expect(page.getByText('Body weight')).toBeVisible()
  await page.screenshot({ path: `test-results/${info.project.name}-progress.png`, fullPage: true })

  expect(errors.filter((e) => !e.includes('/api/scanner'))).toEqual([])
})
