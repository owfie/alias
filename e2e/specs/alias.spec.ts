import { expect, test, type Page } from '@playwright/test'

/**
 * §10 e2e — the definition of done in executable form. Runs against the
 * playground on the Supabase local stack, reset to the canonical seed by
 * global-setup.
 */

const DEV_EMAIL = 'dev@polynomial.local'
const DEV_PASSWORD = 'polynomial-dev'

const chip = (page: Page) => page.locator('[data-alias-host] .chip')
// The chip is a container holding two controls: .chip-main (open the toolbar)
// and the hover-revealed .chip-exit (back to yourself). Click the precise one
// — the container's centre is ambiguous, and once hover reveals the exit it
// can sit under the centre of a short chip.
const chipMain = (page: Page) => page.locator('[data-alias-host] .chip-main')
const toolbar = (page: Page) => page.locator('[data-alias-host] .toolbar')
const panel = (page: Page) => page.locator('[data-alias-host] .panel.picker')

async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(DEV_EMAIL)
  await page.getByLabel('Password').fill(DEV_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/board')
}

/** chip → toolbar → Personas; the picker panel enters above the toolbar. */
async function openPicker(page: Page) {
  if (await panel(page).isVisible()) return
  if (await chip(page).isVisible()) await chipMain(page).click()
  await toolbar(page).getByRole('button', { name: 'Personas' }).click()
  await expect(panel(page)).toBeVisible()
}

async function switchTo(page: Page, personaLabel: string | RegExp) {
  await openPicker(page)
  const nav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('option', { name: personaLabel }).click()
  await nav
}

test.describe.configure({ mode: 'serial' })

test('the full alias journey: switch, RLS proof, permission diff, exit, call sheet', async ({
  page,
  browser,
}) => {
  // 1. Log in as the human dev; land on /settings/billing.
  await login(page)
  await page.goto('/settings/billing')
  await expect(page.getByTestId('session-email')).toHaveText(DEV_EMAIL)
  await expect(page.getByTestId('org-name')).toHaveText('Polynomial HQ')
  await expect(page.getByTestId('billing-pro')).toBeVisible()

  // 2. Open the switcher, switch to trial-day-13: the SAME URL now shows the
  //    trial state — through real middleware, a real GoTrue session, and RLS.
  await switchTo(page, /^Trial user/)
  await expect(page).toHaveURL(/\/settings\/billing/)
  await expect(page.getByTestId('billing-trial')).toBeVisible()
  await expect(page.getByTestId('trial-day')).toHaveText('13')
  await expect(page.getByTestId('card-status')).toContainText('No card on file')
  await expect(page.getByTestId('session-email')).toHaveText('trial-day-13@personas.local')

  //    RLS proof: /projects returns only the persona's workspace rows.
  await page.goto('/projects')
  await expect(page.getByTestId('org-name')).toHaveText('Helix Labs')
  await expect(page.getByTestId('projects-list')).toContainText('MVP')
  await expect(page.getByTestId('projects-list')).toContainText('Landing page')
  await expect(page.getByTestId('projects-list')).not.toContainText('API v2')

  // 3. Permission diff: enterprise owner sees the danger action…
  await page.goto('/settings/billing')
  await switchTo(page, /^Owner/)
  await expect(page.getByTestId('billing-enterprise')).toBeVisible()
  await expect(page.getByTestId('danger-strike')).toBeVisible()
  await expect(page.getByTestId('billing-role')).toHaveText('owner')

  //    …and back on trial, it is gone.
  await switchTo(page, /^Trial user/)
  await expect(page.getByTestId('billing-trial')).toBeVisible()
  await expect(page.getByTestId('danger-strike')).toHaveCount(0)

  // 5 (mint while swapped). Copy preview link for the current scene.
  await openPicker(page)
  const callsheetResponse = page.waitForResponse('**/api/__alias__/callsheet')
  await panel(page).getByRole('button', { name: 'Copy preview link' }).click()
  const { url: callSheetUrl } = (await (await callsheetResponse).json()) as { url: string }
  expect(callSheetUrl).toContain('/api/__alias__/enter?token=')
  await page.keyboard.press('Escape') // closes the picker; the toolbar stays

  // 4. Exit to self: the original session restored exactly.
  await openPicker(page)
  const exitNav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('button', { name: 'Back to yourself' }).click()
  await exitNav
  await expect(page.getByTestId('session-email')).toHaveText(DEV_EMAIL)
  await page.goto('/projects')
  await expect(page.getByTestId('org-name')).toHaveText('Polynomial HQ')
  await expect(page.getByTestId('projects-list')).toContainText('Mobile app')

  // 5 (redeem). The preview link works in a FRESH browser context: lands on
  // the route, authed as the persona, with the scenario's data.
  const freshContext = await browser.newContext()
  const freshPage = await freshContext.newPage()
  await freshPage.goto(callSheetUrl)
  await freshPage.waitForURL('**/settings/billing')
  await expect(freshPage.getByTestId('billing-trial')).toBeVisible()
  await expect(freshPage.getByTestId('session-email')).toHaveText('trial-day-13@personas.local')
  await freshContext.close()
})

test('the empty state is reachable in one click', async ({ page }) => {
  await login(page)
  await page.goto('/projects')
  await switchTo(page, /^New workspace/)
  await expect(page.getByTestId('projects-empty')).toBeVisible()
  await expect(page.getByTestId('projects-empty')).toContainText('The first project starts here')

  // Leave the world as we found it.
  await openPicker(page)
  const exitNav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('button', { name: 'Back to yourself' }).click()
  await exitNav
})

test('7. middleware integrity: unauthenticated users still get redirected', async ({
  browser,
}) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/settings/billing')
  await page.waitForURL('**/login')
  await context.close()
})

test('the overlay is contained: hostile host styles cannot reach into the shadow root', async ({
  page,
}) => {
  await login(page)
  await expect(chip(page)).toBeVisible()

  await page.addStyleTag({
    content: '* { font-size: 60px !important; background: red !important; }',
  })
  const fontSize = await chip(page).evaluate((el) => getComputedStyle(el).fontSize)
  expect(fontSize).toBe('13px')
})

test('keyboard-first: hotkey opens, arrows navigate, Escape closes', async ({ page }) => {
  await login(page)
  await page.keyboard.press('ControlOrMeta+Shift+KeyA')
  await expect(panel(page)).toBeVisible()
  await expect(page.locator('[data-alias-host] .search')).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
})
