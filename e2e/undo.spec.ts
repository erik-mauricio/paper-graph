import { expect, test, type Page } from '@playwright/test'
import { argumentNodes, center, drag, edges, node, openSample, plusOf, saved } from './helpers'

test.beforeEach(async ({ page }) => openSample(page))

const undoButton = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true }).first()
const redoButton = (page: Page) => page.getByRole('button', { name: 'Redo', exact: true })

test('moving a node can be undone and redone from the keyboard', async ({ page }) => {
  await expect(undoButton(page)).toBeDisabled()
  const before = (await node(page, 'e8').boundingBox())!
  const from = await center(node(page, 'e8'))
  await drag(page, from, { x: from.x + 150, y: from.y + 60 })
  const moved = (await node(page, 'e8').boundingBox())!
  expect(moved.x).toBeGreaterThan(before.x + 100)

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await node(page, 'e8').boundingBox())!.x).toBeCloseTo(before.x, 0)
  // Back to the AI's graph, so nothing is saved and the "Edited" badge goes.
  expect(await saved(page)).toBeNull()
  await expect(page.getByText('Edited', { exact: true })).toHaveCount(0)

  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(async () => (await node(page, 'e8').boundingBox())!.x).toBeCloseTo(moved.x, 0)
  await expect(redoButton(page)).toBeDisabled()
})

test('adding a linked node is undone in one step', async ({ page }) => {
  const edgeCount = await edges(page).count()
  await (await plusOf(page, 'c4')).click()
  await page.getByRole('button', { name: /Add evidence for this/ }).click()
  await page.locator('dialog[open] textarea').fill('A new result')
  await page.locator('dialog[open]').getByRole('button', { name: 'Add to graph' }).click()
  await expect(argumentNodes(page)).toHaveCount(16)
  await expect(edges(page)).toHaveCount(edgeCount + 1)

  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 400 } })
  await undoButton(page).click()
  await expect(argumentNodes(page)).toHaveCount(15)
  await expect(edges(page)).toHaveCount(edgeCount)
})

test('Reset to AI graph can be undone', async ({ page }) => {
  await page.getByRole('button', { name: '+ Node' }).click()
  await page.locator('dialog[open] textarea').fill('My note')
  await page.locator('dialog[open]').getByRole('button', { name: 'Add to graph' }).click()
  await expect(argumentNodes(page)).toHaveCount(16)

  await page.locator('summary[aria-label="More graph options"]').click()
  await page.getByRole('button', { name: 'Reset to AI graph' }).click()
  await page.locator('dialog[open]').getByRole('button', { name: 'Reset graph' }).click()
  await expect(argumentNodes(page)).toHaveCount(15)

  await undoButton(page).click()
  await expect(argumentNodes(page)).toHaveCount(16)
  await expect(page.getByText('My note')).toBeVisible()
})

test('Undo while typing in a field is left to the field', async ({ page }) => {
  await node(page, 'e8').click()
  await page.keyboard.press('Delete')
  await expect(argumentNodes(page)).toHaveCount(14)

  const search = page.getByLabel('Search nodes and quotes')
  await search.fill('sleep')
  await search.press('ControlOrMeta+z')
  // The graph wasn't touched.
  await expect(argumentNodes(page)).toHaveCount(14)
})
