import { expect, test, type Page } from '@playwright/test'
import { node, openSample } from './helpers'

test.beforeEach(async ({ page }) => openSample(page))

const search = (page: Page) => page.getByLabel('Search nodes and quotes')
const opacity = (page: Page, id: string) => node(page, id).evaluate((el) => getComputedStyle(el).opacity)
const status = (page: Page) => page.getByRole('search').locator('[aria-live]')

test('search dims what does not match and Enter jumps through the matches', async ({ page }) => {
  await search(page).fill('caffeine')
  await expect(status(page)).toHaveText(/\d+ matches/)
  // c4 is about caffeine; c1 isn't.
  await expect.poll(() => opacity(page, 'c4')).toBe('1')
  await expect.poll(() => opacity(page, 'c1')).toBe('0.25')

  await search(page).press('Enter')
  await expect(status(page)).toHaveText(/^1 of \d+$/)
  // The match is selected, so its details open.
  await expect(page.getByRole('complementary', { name: /details/ })).toBeVisible()

  // Escape clears the search and nothing is dimmed.
  await search(page).press('Escape')
  await expect(search(page)).toHaveValue('')
  await expect(page.getByRole('complementary', { name: /details/ })).toBeVisible()
})

test('a search with no matches says so', async ({ page }) => {
  await search(page).fill('quantum entanglement')
  await expect(status(page)).toHaveText('No matches')
})

test('type chips show only those kinds of node', async ({ page }) => {
  const methods = page.getByRole('group', { name: 'Show only' }).getByRole('button', { name: /Methods/ })
  await methods.click()
  await expect(methods).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => opacity(page, 'm1')).toBe('1')
  await expect.poll(() => opacity(page, 'c1')).toBe('0.25')

  await page.getByRole('group', { name: 'Show only' }).getByRole('button', { name: 'Clear' }).click()
  await expect.poll(() => opacity(page, 'c1')).toBe('1')
})

test('the weak spots chip shows only weak spots, and is off when there are none', async ({ page }) => {
  const weak = page.getByRole('group', { name: 'Show only' }).getByRole('button', { name: /Weak spots/ })
  // The sample's one weak spot: c3, whose quote only partly backs it.
  await weak.click()
  await expect.poll(() => opacity(page, 'c3')).toBe('1')
  await expect.poll(() => opacity(page, 'c1')).toBe('0.25')
  await page.getByRole('group', { name: 'Show only' }).getByRole('button', { name: 'Clear' }).click()

  // New text drops the AI's rating, leaving no weak spots.
  await node(page, 'c3').dblclick()
  await page.locator('dialog[open] textarea').fill('A 30-minute nap does not replace a full night of sleep.')
  await page.locator('dialog[open] button[type="submit"]').click()
  await expect(weak).toBeDisabled()
})

test('Ctrl/Cmd+F focuses the search', async ({ page }) => {
  await page.locator('.react-flow__pane').click({ position: { x: 600, y: 700 } })
  await page.keyboard.press('ControlOrMeta+f')
  await expect(search(page)).toBeFocused()
})
