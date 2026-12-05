import { expect, test, type Page } from '@playwright/test'
import { openSample } from './helpers'

test.beforeEach(async ({ page }) => openSample(page))

// Adds a claim with nothing linked to it: a weak spot.
async function addLoneClaim(page: Page, text: string) {
  await page.getByRole('button', { name: '+ Node' }).click()
  const dialog = page.locator('dialog[open]')
  await dialog.getByRole('radio', { name: 'Claim' }).check()
  await dialog.locator('textarea').fill(text)
  await dialog.getByRole('button', { name: 'Add to graph' }).click()
}

test('the sample has no weak spots', async ({ page }) => {
  await expect(page.locator('.react-flow__node-argument .badge', { hasText: 'no evidence' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'List' }).click()
  await expect(page.getByRole('heading', { name: /Claims/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Weak spots/ })).toHaveCount(0)
})

test('a claim with nothing behind it is flagged on the graph and in the list', async ({ page }) => {
  await addLoneClaim(page, 'Students should nap daily.')
  const card = page.locator('.react-flow__node-argument', { hasText: 'Students should nap daily.' })
  await expect(card.locator('.badge', { hasText: 'no evidence' })).toBeVisible()

  await page.getByRole('tab', { name: 'List' }).click()
  const box = page.getByRole('region', { name: 'Weak spots (1)' })
  await expect(box).toContainText('Nothing backs these claims up')

  // Clicking it opens that claim in the list.
  await box.getByRole('button', { name: /Students should nap daily/ }).click()
  const claim = page.locator('details', { hasText: 'Students should nap daily.' })
  await expect(claim).toHaveAttribute('open', '')
  await expect(claim.getByText('No evidence linked to this claim.')).toBeVisible()
})
