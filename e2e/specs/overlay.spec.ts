import { expect, test } from '@playwright/test'

// Stub the Alias boundary so these checks run in either example without
// minting provider sessions. The full journey exercises the real handler.
const state = {
  env: 'development',
  activePersonaId: 'pro',
  activeStateId: 'full',
  intentToken: 'fresh',
  personas: [
    {
      id: 'pro',
      label: 'Pro',
      scenario: null,
      states: [{ id: 'full', label: 'All seats filled' }],
    },
  ],
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/__alias__/state', (route) => route.fulfill({ json: state }))
})

test('hovering a short label keeps the pointer on the launcher', async ({ page }) => {
  await page.goto('/')
  const root = page.locator('[data-alias-host]')
  const chip = root.locator('.chip-main')
  await expect(chip).toHaveText('Pro')
  const before = await chip.boundingBox()
  await chip.hover()
  await expect(root.locator('.chip-exit')).toBeVisible()
  expect(await chip.boundingBox()).toEqual(before)
  await page.mouse.down()
  await page.mouse.up()
  await expect(root.getByRole('button', { name: 'Personas' })).toBeFocused()
})

test('Enter on a footer control uses a fresh intent and retry preserves the link target', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto('/')
  const root = page.locator('[data-alias-host]')
  await root.locator('.chip-main').click()
  await root.getByRole('button', { name: 'Personas' }).press('Enter')
  await expect(root.getByRole('combobox')).toBeFocused()
  // Rotate the intent after opening, as on a long-lived dev page.
  await page.route('**/api/__alias__/state', (route) =>
    route.fulfill({ json: { ...state, intentToken: 'renewed' } }),
  )
  let attempts = 0
  const url = 'https://example.test/api/__alias__/enter?token=example'
  await page.route('**/api/__alias__/callsheet', (route) => {
    expect(route.request().headers()['x-alias-intent']).toBe('renewed')
    expect(route.request().postDataJSON()).toMatchObject({ personaId: 'pro', stateId: 'full' })
    attempts++
    return attempts === 1
      ? route.fulfill({ status: 500, json: { message: 'Try again' } })
      : route.fulfill({ json: { url } })
  })
  await root.getByRole('button', { name: 'Copy preview link' }).press('Enter')
  await root.getByRole('button', { name: 'Retry' }).press('Enter')
  await expect(root.getByLabel('Copy this link manually')).toHaveValue(url)
  await page.keyboard.press('Escape')
  await expect(root.getByRole('button', { name: 'Personas' })).toBeFocused()
})

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 480 } })

  test('exit, picker and state navigation fit on a small screen', async ({ page }) => {
    await page.goto('/')
    const root = page.locator('[data-alias-host]')
    await expect(root.locator('.chip-exit')).toBeInViewport({ ratio: 1 })
    await root.locator('.chip-main').tap()
    await root.getByRole('button', { name: 'Personas' }).tap()
    await expect(root.getByRole('dialog')).toBeInViewport({ ratio: 1 })
    await root.locator('.states-count').tap()
    await root.getByRole('button', { name: 'Back to personas' }).tap()
    await expect(root.getByRole('combobox', { name: 'Search personas' })).toBeFocused()
  })
})
