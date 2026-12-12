import { expect, test, type Page } from '@playwright/test'
import { node, openSample } from './helpers'

test.beforeEach(async ({ page }) => openSample(page))

// Adds a claim with nothing linked to it: a weak spot.
async function addLoneClaim(page: Page, text: string) {
  await page.getByRole('button', { name: '+ Node' }).click()
  const dialog = page.locator('dialog[open]')
  await dialog.getByRole('radio', { name: 'Claim' }).check()
  await dialog.locator('textarea').fill(text)
  await dialog.getByRole('button', { name: 'Add to graph' }).click()
}

// Rewrites c3's text in the edit dialog.
async function editC3Text(page: Page, text: string) {
  await node(page, 'c3').dblclick()
  const dialog = page.locator('dialog[open]')
  await dialog.locator('textarea').fill(text)
  await dialog.locator('button[type="submit"]').click()
}

const PARTIAL_GAP = 'The study tested only a 30-minute nap; the claim covers all short naps.'

test("the sample's only weak spot is the partly supported nap claim", async ({ page }) => {
  await expect(page.locator('.react-flow__node-argument .badge', { hasText: 'no evidence' })).toHaveCount(0)
  await expect(page.locator('.react-flow__node-argument .badge', { hasText: 'partly supported' })).toHaveCount(1)
  await page.getByRole('tab', { name: 'List' }).click()
  const box = page.getByRole('region', { name: 'Weak spots (1)' })
  await expect(box).toContainText('Quote only partly backs this')
  await expect(box).toContainText(PARTIAL_GAP)
})

test('a partly supported claim shows why on its card and in its details', async ({ page }) => {
  const badge = node(page, 'c3').locator('.badge', { hasText: 'partly supported' })
  await expect(badge).toBeVisible()
  await expect(badge).toHaveAttribute('title', new RegExp(PARTIAL_GAP.slice(0, 30)))

  await node(page, 'c3').click()
  const panel = page.getByRole('complementary', { name: /details/ })
  await expect(panel.getByText('Partly supported')).toBeVisible()
  await expect(panel.getByText(PARTIAL_GAP)).toBeVisible()
})

test("rewriting a partly supported claim's text drops the warning", async ({ page }) => {
  await editC3Text(page, 'A 30-minute nap does not replace a full night of sleep for memory.')
  await expect(node(page, 'c3').locator('.badge', { hasText: 'partly supported' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'List' }).click()
  await expect(page.getByRole('heading', { name: /Weak spots/ })).toHaveCount(0)
})

test('a claim with nothing behind it is flagged on the graph and in the list', async ({ page }) => {
  await addLoneClaim(page, 'Students should nap daily.')
  const card = page.locator('.react-flow__node-argument', { hasText: 'Students should nap daily.' })
  await expect(card.locator('.badge', { hasText: 'no evidence' })).toBeVisible()

  await page.getByRole('tab', { name: 'List' }).click()
  // The new claim plus the sample's partly supported c3.
  const box = page.getByRole('region', { name: 'Weak spots (2)' })
  await expect(box).toContainText('Nothing backs these claims up')

  // Clicking it opens that claim in the list.
  await box.getByRole('button', { name: /Students should nap daily/ }).click()
  const claim = page.locator('details', { hasText: 'Students should nap daily.' })
  await expect(claim).toHaveAttribute('open', '')
  await expect(claim.getByText('No evidence linked to this claim.')).toBeVisible()
})
