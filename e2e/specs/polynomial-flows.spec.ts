import { expect, test, type Page } from '@playwright/test'

/**
 * Polynomial depth: roles as RLS rows on the issue board, board write
 * permissions, server-side wizard state, plan gating, seat limits, and
 * identity-vs-scenario. Serial like the main journey; every switch re-seeds
 * its scenario (idempotent), and the tests lean on that for determinism.
 */

const DEV_EMAIL = 'dev@polynomial.local'
const DEV_PASSWORD = 'polynomial-dev'

const chip = (page: Page) => page.locator('[data-alias-host] .chip')
// The chip holds two controls: .chip-main (open the toolbar) and the
// hover-revealed .chip-exit. Click the precise one — the container's centre
// is ambiguous once hover reveals the exit on a short chip.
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

/** Two-step picker (§5): persona step → `n states ›` → state step → state. */
async function switchToState(page: Page, personaLabel: string | RegExp, stateLabel: string) {
  await openPicker(page)
  await panel(page)
    .getByRole('option', { name: personaLabel })
    .locator('.states-count')
    .click()
  const nav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('option', { name: stateLabel }).click()
  await nav
}

async function exitToSelf(page: Page) {
  await openPicker(page)
  const nav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('button', { name: 'Back to yourself' }).click()
  await nav
}

test.describe.configure({ mode: 'serial' })

test('roles are rows: the Meridian ladder through one shared scenario', async ({ page }) => {
  await login(page)

  // Member: the whole board (10 issues), move menus, but no billing nav and
  // no invoice history.
  await switchTo(page, /^Member/)
  await expect(page.getByTestId('org-role')).toHaveText('member')
  await page.goto('/board')
  await expect(page.getByTestId('issue-card')).toHaveCount(10)
  await expect(page.getByTestId('issue-menu')).toHaveCount(10)
  await expect(page.getByTestId('nav-billing')).toHaveCount(0)
  await expect(page.getByTestId('nav-members')).toBeVisible()
  await page.goto('/settings/invoices')
  await expect(page.getByTestId('invoices-not-available')).toBeVisible()
  await expect(page.getByTestId('invoice-row')).toHaveCount(0)

  // Guest: only issues inside shared projects — same query, 5 rows. No write
  // affordances, no members, no insights.
  await switchTo(page, /^Guest/)
  await expect(page.getByTestId('org-role')).toHaveText('guest')
  await page.goto('/projects')
  await expect(page.getByTestId('projects-list')).toContainText('Platform 2.0')
  await expect(page.getByTestId('projects-list')).toContainText('Customer portal')
  await expect(page.getByTestId('projects-list')).not.toContainText('Internal tools')
  await page.goto('/board')
  await expect(page.getByTestId('issue-card')).toHaveCount(5)
  await expect(page.getByTestId('issue-menu')).toHaveCount(0)
  await expect(page.getByTestId('nav-members')).toHaveCount(0)
  await expect(page.getByTestId('nav-insights')).toHaveCount(0)

  // Owner: invoice history and the danger zone.
  await switchTo(page, /^Owner/)
  await page.goto('/settings/invoices')
  await expect(page.getByTestId('invoice-row')).toHaveCount(6)
  await page.goto('/settings/billing')
  await expect(page.getByTestId('danger-strike')).toBeVisible()

  await exitToSelf(page)
})

test('the board moves: member drags an issue through the columns, lead deletes', async ({
  page,
}) => {
  await login(page)

  // Member moves the deploy-bot issue from In Progress to Done. The column
  // updates OPTIMISTICALLY (instant), so wait for the server action's
  // response before switching personas — otherwise the still-in-flight
  // action's response races the freshly minted lead session.
  await switchTo(page, /^Member/)
  await page.goto('/board')
  const deployBot = page.getByTestId('issue-card').filter({ hasText: 'Deploy bot posts' })
  await expect(page.getByTestId('column-done').getByTestId('issue-card')).toHaveCount(2)
  await deployBot.getByTestId('issue-menu').click()
  const moveDone = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/board',
  )
  await page.getByTestId('move-to-done').click()
  await expect(
    page.getByTestId('column-done').getByTestId('issue-card').filter({ hasText: 'Deploy bot posts' }),
  ).toBeVisible()
  await expect(page.getByTestId('column-done').getByTestId('issue-card')).toHaveCount(3)
  await moveDone

  // Lead deletes an issue outright (member cannot — no delete item).
  await switchTo(page, /^Lead/)
  await expect(page.getByTestId('org-role')).toHaveText('lead')
  await page.goto('/board')
  await expect(page.getByTestId('issue-card')).toHaveCount(10) // re-seeded on switch
  const runbook = page.getByTestId('issue-card').filter({ hasText: 'On-call runbook' })
  await runbook.getByTestId('issue-menu').click()
  const deleteDone = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/board',
  )
  await page.getByTestId('issue-delete').click()
  await expect(page.getByTestId('issue-card')).toHaveCount(9)
  await deleteDone

  await exitToSelf(page)
})

test('wizard resume, plan gating, seat limits, one identity two worlds', async ({ page }) => {
  await login(page)

  // Mid-onboarding persona: the app itself routes you back into the wizard —
  // progress is server state, not localStorage.
  await switchTo(page, /^New owner/)
  await page.waitForURL('**/onboarding')
  await expect(page.getByTestId('wizard-step')).toContainText('Step 2 of 4')
  await expect(page.getByTestId('wizard-summary-name')).toContainText('First Light')
  await page.getByTestId('wizard-first-production').fill('Console')
  await page.getByTestId('wizard-continue').click()
  await expect(page.getByTestId('wizard-step')).toContainText('Step 3 of 4')
  await page.reload()
  await expect(page.getByTestId('wizard-step')).toContainText('Step 3 of 4')

  // Plan gate: the trial workspace sees the upsell, not the numbers.
  await switchTo(page, /^Trial user/)
  await page.goto('/insights')
  await expect(page.getByTestId('plan-gate-upsell')).toBeVisible()
  await expect(page.getByTestId('insights-tiles')).toHaveCount(0)

  // Seat ceiling: meter full, invites blocked. (Two-step: Pro → state.)
  await switchToState(page, /^Pro\b/, 'All seats filled')
  await page.goto('/members')
  await expect(page.getByTestId('seat-meter')).toHaveText('5 of 5 seats in use')
  await expect(page.getByTestId('invite-blocked')).toBeVisible()
  await expect(page.getByTestId('invite-cta')).toHaveCount(0)

  // One identity, two worlds: the SAME founder email, flipped by state.
  await switchToState(page, /^Founder/, 'Day zero')
  await page.goto('/projects')
  await expect(page.getByTestId('session-email')).toHaveText('founder@personas.local')
  await expect(page.getByTestId('projects-empty')).toBeVisible()

  await switchToState(page, /^Founder/, 'Year one')
  await page.goto('/projects')
  await expect(page.getByTestId('session-email')).toHaveText('founder@personas.local')
  await expect(page.getByTestId('org-name')).toHaveText('Gradient')
  await expect(page.getByTestId('projects-list')).toContainText('Design system')
  await expect(page.locator('[data-testid="projects-list"] li')).toHaveCount(8)

  await exitToSelf(page)
})
