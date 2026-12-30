import { expect, test } from '@playwright/test'

test('vanilla app changes server-rendered permissions and restores the member', async ({ page }) => {
  await page.goto('http://127.0.0.1:3230')
  const heading = page.getByRole('heading', { level: 2 })
  await expect(heading).toHaveText('Member · You')
  await page.getByRole('button', { name: 'Owner' }).click()
  await expect(page.getByText('Next invoice · $120')).toBeVisible()
  await page.getByRole('button', { name: 'Viewer' }).click()
  await expect(heading).toHaveText('Viewer')
  await expect(page.getByText(/Next invoice/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to yourself' }).click()
  await expect(heading).toHaveText('Member · You')
})

const site = 'http://127.0.0.1:3240'

for (const width of [320, 390, 546, 781, 1440]) {
  test('site typography, demo and navigation at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', response => { if (!response.ok()) errors.push(response.url()) })
    await page.goto(site)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const typography = await page.locator('main h1, main h2, main p, main li').evaluateAll(nodes =>
      nodes.map(node => {
        const style = getComputedStyle(node)
        return [style.fontSize, style.fontWeight, node.matches('h1,h2') ? 'heading' : 'body']
      }))
    for (const [size, weight, type] of typography) {
      expect(size).toBe('14px')
      expect(weight).toBe(type === 'heading' ? '500' : '400')
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const demo = page.locator('#demo')
    const button = (name: string) => demo.getByRole('button', { name, exact: true })
    await expect(button('Play demo')).toBeVisible()
    await expect(demo.getByText('Maya Chen')).toBeVisible()
    await expect(demo.getByText('Paid', { exact: true })).toHaveCount(2)
    await button('Member').click()
    await expect(demo.getByText('Wilson Lu')).toBeVisible()
    await expect(demo.getByText('November')).toBeHidden()
    await expect(demo.getByText('Only owners can view invoices.')).toBeVisible()
    await expect(demo.getByText('Pro plan')).toBeVisible()
    await button('2 states').click()
    await button('Card declined').click()
    await expect(demo.getByText('Failed', { exact: true })).toBeVisible()
    await expect(button('Owner')).toBeFocused()
    await button('2 states').click()
    await button('Up to date').click()
    await expect(demo.getByText('Failed', { exact: true })).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(button('Member')).toBeHidden()
    await page.keyboard.press('Control+Shift+KeyA')
    await expect(button('Owner')).toBeFocused()
    const clipped = await demo.locator('button:visible, .invoice:visible, .app, .picker, .billing').evaluateAll(
      nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent))
    expect(clipped).toEqual([])
    if (width <= 780) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Install', exact: true }).click()
    await expect(page).toHaveURL(/#install$/)
    await expect(page.getByRole('heading', { name: 'Install' })).toBeInViewport()
    await page.getByRole('button', { name: 'Copy setup commands' }).click()
    await expect(page.locator('.notice')).toContainText(/copied|selected/)
    expect(errors).toEqual([])
  })
}

test('playback cycles in view and stops when someone uses the picker', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(site)
  const demo = page.locator('#demo')
  await expect(demo.getByRole('button', { name: 'Pause demo' })).toBeVisible()
  await expect(demo.getByText('Wilson Lu')).toBeVisible({ timeout: 7000 })
  await demo.getByRole('button', { name: 'Owner', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Play demo' })).toBeVisible()
  await expect(demo.getByText('Maya Chen')).toBeVisible()
})
