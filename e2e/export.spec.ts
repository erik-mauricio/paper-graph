import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { argumentNodes, openSample } from './helpers'

test.beforeEach(async ({ page }) => {
  await openSample(page)
})

// Picks an item from the graph's ⋯ menu and returns the file it downloads.
async function exportFrom(page: Page, item: string) {
  await page.locator('summary[aria-label="More graph options"]').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: item }).click()])
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) }
}

test('exports the graph as a Markdown outline', async ({ page }) => {
  const { name, bytes } = await exportFrom(page, 'Markdown outline')
  const markdown = bytes.toString('utf8')
  expect(name).toBe('sleep-duration-and-memory-consolidation-in-undergraduate.md')
  expect(markdown).toMatch(/^# Sleep Duration and Memory Consolidation in Undergraduate Students\n/)
  expect(markdown).toContain('### Claim 1: Longer sleep improves next-day recall of newly learned material.')
  expect(markdown).toContain('## Methods (3)')
})

test('exports the whole graph as a PNG image', async ({ page }) => {
  const { name, bytes } = await exportFrom(page, 'Image (PNG)')
  expect(name.endsWith('.png')).toBe(true)
  // The PNG signature, and more than a blank image's worth of data.
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG')
  expect(bytes.length).toBeGreaterThan(50_000)
  // Width and height (big-endian, from the IHDR chunk) frame the whole graph.
  expect(bytes.readUInt32BE(16)).toBeGreaterThan(1000)
})

test('a backup restores the graph after it has been changed', async ({ page }) => {
  const { name, bytes } = await exportFrom(page, 'Backup file (JSON)')
  expect(name.endsWith('-backup.json')).toBe(true)
  expect(JSON.parse(bytes.toString('utf8'))).toMatchObject({ app: 'papergraph', kind: 'graph-backup', paperId: 'sample' })

  // Delete a node, then restore the backup.
  await page.locator('.react-flow__node[data-id="e1"]').click()
  await page.keyboard.press('Delete')
  await expect(argumentNodes(page)).toHaveCount(14)

  await page.locator('summary[aria-label="More graph options"]').click()
  await page.getByLabel('Backup file to restore').setInputFiles({ name, mimeType: 'application/json', buffer: bytes })
  await page.locator('dialog[open]').getByRole('button', { name: 'Restore backup' }).click()
  await expect(argumentNodes(page)).toHaveCount(15)
  await expect(page.getByRole('status').filter({ hasText: 'Backup restored.' })).toBeVisible()
})

test('a file that is not a backup is refused with a message', async ({ page }) => {
  await page.locator('summary[aria-label="More graph options"]').click()
  await page
    .getByLabel('Backup file to restore')
    .setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') })
  await expect(page.getByRole('alert').filter({ hasText: "That file isn't a PaperGraph backup." })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})
