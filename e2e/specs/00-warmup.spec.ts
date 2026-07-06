import { expect, test } from '@playwright/test'

/**
 * Runs first (alphabetical, single worker): walks every route once so Next's
 * dev-mode on-demand compilation happens here, under a generous timeout,
 * instead of inside a real assertion window on slow CI runners.
 */
test('warmup: compile every route', async ({ page }) => {
  test.setTimeout(180_000)

  await page.goto('/login')
  await page.getByLabel('Email').fill('dev@backlot.local')
  await page.getByLabel('Password').fill('backlot-dev')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/projects', { timeout: 120_000 })

  await page.goto('/settings/billing')
  await expect(page.getByTestId('session-email')).toHaveText('dev@backlot.local', {
    timeout: 120_000,
  })

  // Overlay state endpoint + chunks.
  await page.locator('[data-alias-host] .chip').click()
  await expect(page.locator('[data-alias-host] .panel')).toBeVisible({ timeout: 60_000 })
})
