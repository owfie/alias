import { expect, test, type Page } from '@playwright/test'

/**
 * Phase-2 Backlot depth: roles as RLS rows, the approval chain, server-side
 * wizard state, plan gating, seat limits, and identity-vs-scenario. Serial
 * like the main journey; every switch re-seeds its scenario (idempotent), and
 * the tests lean on that for determinism.
 */

const DEV_EMAIL = 'dev@backlot.local'
const DEV_PASSWORD = 'backlot-dev'

const chip = (page: Page) => page.locator('[data-alias-host] .chip')
const panel = (page: Page) => page.locator('[data-alias-host] .panel')

async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(DEV_EMAIL)
  await page.getByLabel('Password').fill(DEV_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/projects')
}

async function switchTo(page: Page, personaLabel: string | RegExp) {
  await chip(page).click()
  await expect(panel(page)).toBeVisible()
  const nav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('option', { name: personaLabel }).click()
  await nav
}

async function exitToSelf(page: Page) {
  await chip(page).click()
  const nav = page.waitForNavigation({ waitUntil: 'load' })
  await panel(page).getByRole('button', { name: 'Exit to self' }).click()
  await nav
}

test.describe.configure({ mode: 'serial' })

test('roles are rows: the Meridian ladder through one shared scenario', async ({ page }) => {
  await login(page)

  // Crew: own submissions only (2 of the 5 seeded), no billing nav, no invoices.
  await switchTo(page, /Crew · Meridian/)
  await expect(page.getByTestId('org-role')).toHaveText('crew')
  await page.goto('/approvals')
  await expect(page.getByTestId('approval-row')).toHaveCount(2)
  await expect(page.getByTestId('approvals-list')).toContainText('Night-shoot overtime')
  await expect(page.getByTestId('approvals-list')).not.toContainText('Stunt rigging upgrade')
  await expect(page.getByTestId('nav-billing')).toHaveCount(0)
  await expect(page.getByTestId('nav-team')).toBeVisible()
  await page.goto('/settings/invoices')
  await expect(page.getByTestId('invoices-not-available')).toBeVisible()
  await expect(page.getByTestId('invoice-row')).toHaveCount(0)

  // Producer: the full queue (same query, more rows), but no approve button
  // on the reviewed item — sign-off is the owner's.
  await switchTo(page, /Producer · Meridian/)
  await page.goto('/approvals')
  await expect(page.getByTestId('approval-row')).toHaveCount(5)
  await page
    .getByTestId('approval-row')
    .filter({ hasText: 'Reshoot window' })
    .click()
  await expect(page.getByTestId('approval-detail-status')).toHaveText('reviewed')
  await expect(page.getByTestId('approve-cta')).toHaveCount(0)
  await expect(page.getByTestId('no-action')).toContainText('Waiting on the owner')

  // Client viewer: only client-visible productions; approvals not even in nav.
  await switchTo(page, /Client viewer · Meridian/)
  await page.goto('/projects')
  await expect(page.getByTestId('projects-list')).toContainText('Meridian Slate 2026')
  await expect(page.getByTestId('projects-list')).toContainText('Northern Light')
  await expect(page.getByTestId('projects-list')).not.toContainText('The Second Unit')
  await expect(page.getByTestId('nav-approvals')).toHaveCount(0)
  await expect(page.getByTestId('nav-team')).toHaveCount(0)

  // Owner: invoice history and the danger zone.
  await switchTo(page, /Owner · Meridian/)
  await page.goto('/settings/invoices')
  await expect(page.getByTestId('invoice-row')).toHaveCount(6)
  await page.goto('/settings/billing')
  await expect(page.getByTestId('danger-strike')).toBeVisible()

  await exitToSelf(page)
})

test('the approval chain moves: producer reviews, owner signs', async ({ page }) => {
  await login(page)

  // Producer takes the submitted request through review.
  await switchTo(page, /Producer · Meridian/)
  await page.goto('/approvals')
  await page
    .getByTestId('approval-row')
    .filter({ hasText: 'Night-shoot overtime' })
    .click()
  await expect(page.getByTestId('approval-detail-status')).toHaveText('submitted')
  await page.getByTestId('review-cta').click()
  await expect(page.getByTestId('approval-detail-status')).toHaveText('reviewed')

  // Owner approves. Switching re-seeds meridian-full (replace-set), so the
  // deterministic 'reviewed' row is the seeded reshoot request.
  await switchTo(page, /Owner · Meridian/)
  await page.goto('/approvals')
  await page
    .getByTestId('approval-row')
    .filter({ hasText: 'Reshoot window' })
    .click()
  await expect(page.getByTestId('approval-detail-status')).toHaveText('reviewed')
  await page.getByTestId('approve-cta').click()
  await expect(page.getByTestId('approval-detail-status')).toHaveText('approved')
  await expect(page.getByTestId('approval-chain')).toContainText('Owner sign-off by you')

  await exitToSelf(page)
})

test('wizard resume, plan gating, seat limits, one identity two worlds', async ({ page }) => {
  await login(page)

  // Mid-onboarding persona: the app itself routes you back into the wizard —
  // progress is server state, not localStorage.
  await switchTo(page, /New owner · mid-onboarding/)
  await page.waitForURL('**/onboarding')
  await expect(page.getByTestId('wizard-step')).toContainText('Step 2 of 4')
  await expect(page.getByTestId('wizard-summary-name')).toContainText('First Light Films')
  await page.getByTestId('wizard-first-production').fill('Opening Night')
  await page.getByTestId('wizard-continue').click()
  await expect(page.getByTestId('wizard-step')).toContainText('Step 3 of 4')
  await page.reload()
  await expect(page.getByTestId('wizard-step')).toContainText('Step 3 of 4')

  // Plan gate: the trial org sees the upsell, not the queue.
  await switchTo(page, /Trial user · day 13/)
  await page.goto('/approvals')
  await expect(page.getByTestId('plan-gate-upsell')).toBeVisible()
  await expect(page.getByTestId('approval-row')).toHaveCount(0)

  // Seat ceiling: meter full, invites blocked.
  await switchTo(page, /Pro · all seats filled/)
  await page.goto('/team')
  await expect(page.getByTestId('seat-meter')).toHaveText('5 of 5 seats in use')
  await expect(page.getByTestId('invite-blocked')).toBeVisible()
  await expect(page.getByTestId('invite-cta')).toHaveCount(0)

  // One identity, two worlds: the SAME founder email, flipped by scenario.
  await switchTo(page, /Founder · day zero/)
  await page.goto('/projects')
  await expect(page.getByTestId('session-email')).toHaveText('founder@personas.local')
  await expect(page.getByTestId('projects-empty')).toBeVisible()

  await switchTo(page, /Founder · year one/)
  await page.goto('/projects')
  await expect(page.getByTestId('session-email')).toHaveText('founder@personas.local')
  await expect(page.getByTestId('org-name')).toHaveText('Gaffer & Grip Co')
  await expect(page.getByTestId('projects-list')).toContainText('Magic Hour II')
  await expect(page.locator('[data-testid="projects-list"] li')).toHaveCount(8)

  await exitToSelf(page)
})
