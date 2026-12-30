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

for (const width of [320, 390, 900, 1440]) {
  test('site demo, navigation and layout at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', response => { if (!response.ok()) errors.push(response.url()) })
    await page.goto('http://127.0.0.1:3240')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const chip = page.getByRole('button', { name: 'Toggle persona picker' })
    for (const [name, count] of [['Guest', 1], ['Member', 2], ['Owner', 3], ['Back to yourself', 1]] as const) {
      if (width < 571) await chip.click()
      await page.getByRole('button', { name, exact: true }).click()
      await expect(page.getByRole('listitem')).toHaveCount(count)
      if (name === 'Guest') await expect(page.getByText('Website redesign')).toBeVisible()
    }
    if (width < 851) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Install', exact: true }).click()
    await expect(page).toHaveURL(/#install$/)
    await expect(page.getByRole('heading', { name: 'Install' })).toBeInViewport()
    await page.getByText('Does Alias work without Next.js?').click()
    await expect(page.getByText(/Yes. Mount the Fetch handler/)).toBeVisible()
    expect(errors).toEqual([])
  })
}
