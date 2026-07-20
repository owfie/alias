import { expect, test } from '@playwright/test'

/**
 * Runs first (alphabetical, single worker): walks every route once so Next's
 * dev-mode on-demand compilation happens here, under a generous timeout,
 * instead of inside a real assertion window on slow CI runners.
 */
test('warmup: compile every route', async ({ page }) => {
  test.setTimeout(180_000)

  await page.goto('/login')
  await page.getByLabel('Email').fill('dev@polynomial.local')
  await page.getByLabel('Password').fill('polynomial-dev')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/board', { timeout: 120_000 })
  await expect(page.getByTestId('issue-card').first()).toBeVisible({ timeout: 120_000 })

  await page.goto('/settings/billing')
  await expect(page.getByTestId('session-email')).toHaveText('dev@polynomial.local', {
    timeout: 120_000,
  })

  // Remaining routes (dev is an owner on a pro plan: every nav target exists).
  await page.goto('/projects')
  await expect(page.getByTestId('projects-list').or(page.getByTestId('projects-empty'))).toBeVisible({
    timeout: 120_000,
  })
  await page.goto('/insights')
  await expect(page.getByTestId('insights-tiles').or(page.getByTestId('plan-gate-upsell'))).toBeVisible({
    timeout: 120_000,
  })
  await page.goto('/members')
  await expect(page.getByTestId('team-list').or(page.getByTestId('team-empty'))).toBeVisible({
    timeout: 120_000,
  })
  await page.goto('/settings/invoices')
  await expect(
    page.getByTestId('invoices-list').or(page.getByTestId('invoices-empty')),
  ).toBeVisible({ timeout: 120_000 })
  await page.goto('/onboarding') // no wizard row for the dev workspace → compiles, then bounces
  await page.waitForURL('**/board', { timeout: 120_000 })

  // Overlay state endpoint + chunks: chip → toolbar → Personas → picker.
  await page.locator('[data-alias-host] .chip-main').click()
  await expect(page.locator('[data-alias-host] .toolbar')).toBeVisible({ timeout: 60_000 })
  await page.locator('[data-alias-host] .toolbar').getByRole('button', { name: 'Personas' }).click()
  await expect(page.locator('[data-alias-host] .panel.picker')).toBeVisible({ timeout: 60_000 })
})
