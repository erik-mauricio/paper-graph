import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { argumentNodes } from './helpers'

// A real (tiny) PDF, uploaded through the landing page. The server isn't
// running in these tests, so /api/extract is answered here.
const PDF = 'e2e/fixtures/nap-paper.pdf'
const TITLE = 'Napping and Recall'

const graph = {
  title: TITLE,
  nodes: [
    { id: 'c1', type: 'claim', text: 'Naps improve recall.', source: { page: 1, quote: 'a short nap improves recall the next day' } },
    { id: 'e1', type: 'evidence', text: 'Nappers recalled 18% more.', source: { page: 2, quote: 'recalled 18% more word pairs than controls' } },
  ],
  edges: [{ id: 'l1', from: 'e1', to: 'c1', relation: 'supports' }],
}

// Answers /api/extract and counts the calls, so tests can tell when the AI was asked.
async function mockExtract(page: Page) {
  const calls = { count: 0 }
  await page.route('**/api/extract*', (route) => {
    calls.count++
    return route.fulfill({ json: graph })
  })
  return calls
}

async function upload(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.locator('input[type="file"]').setInputFiles(file)
  await page.getByRole('button', { name: 'Analyze paper' }).click()
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
}

// How many papers this browser has saved (library.ts, IndexedDB).
function savedCount(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('papergraph')
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('meta')) return resolve(0)
          const count = db.transaction('meta').objectStore('meta').count()
          count.onsuccess = () => resolve(count.result)
        }
      }),
  )
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('tip:graph-editing', 'dismissed'))
})

test('an opened paper survives a refresh and reopens from Recent papers without the AI', async ({ page }) => {
  const calls = await mockExtract(page)
  await upload(page, PDF)
  expect(calls.count).toBe(1)
  await expect(page).toHaveURL(/#paper=[0-9a-f]{16}$/)
  await expect.poll(() => savedCount(page)).toBe(1)

  // A refresh reopens the same paper.
  await page.reload()
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
  await expect(argumentNodes(page)).toHaveCount(2)

  // "New paper" goes back to the landing page, which lists it.
  await page.getByRole('button', { name: 'New paper' }).click()
  await expect(page).not.toHaveURL(/#paper=/)
  const recent = page.getByRole('region', { name: 'Recent papers' })
  await expect(recent.getByRole('button', { name: new RegExp(`^${TITLE}`) })).toBeVisible()

  await recent.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click()
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
  await expect(argumentNodes(page)).toHaveCount(2)
  expect(calls.count).toBe(1)
})

test('removing a paper takes it off the list', async ({ page }) => {
  await mockExtract(page)
  await upload(page, PDF)
  await expect.poll(() => savedCount(page)).toBe(1)
  await page.getByRole('button', { name: 'New paper' }).click()

  await page.getByRole('button', { name: `Remove ${TITLE}` }).click()
  await page.locator('dialog[open]').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByRole('region', { name: 'Recent papers' })).toHaveCount(0)
  expect(await savedCount(page)).toBe(0)
})

test('edits stay with the paper when the PDF is renamed', async ({ page }) => {
  await mockExtract(page)
  await upload(page, PDF)
  await page.getByRole('button', { name: '+ Node' }).click()
  await page.locator('dialog[open] textarea').fill('My note on naps')
  await page.locator('dialog[open]').getByRole('button', { name: 'Add to graph' }).click()
  await expect(argumentNodes(page)).toHaveCount(3)

  await page.getByRole('button', { name: 'New paper' }).click()
  const buffer = await readFile(PDF)
  await upload(page, { name: 'renamed copy.pdf', mimeType: 'application/pdf', buffer })
  await expect(argumentNodes(page)).toHaveCount(3)
  await expect(page.getByText('My note on naps')).toBeVisible()
})

test('a link to a paper this browser does not have shows the landing page', async ({ page }) => {
  // Only the hash changes, so reload to start the app with it.
  await page.goto('/#paper=0123456789abcdef')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Analyze paper' })).toBeVisible()
  await expect(page).not.toHaveURL(/#paper=/)
})

test('Cancel on the loading page stops and goes back to the upload page', async ({ page }) => {
  // Hold the graph request until the test lets it go.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/extract*', async (route) => {
    await held
    await route.fulfill({ json: graph }).catch(() => {})
  })

  await page.locator('input[type="file"]').setInputFiles(PDF)
  await page.getByRole('button', { name: 'Analyze paper' }).click()
  await expect(page.getByRole('heading', { name: 'Analyzing your paper' })).toBeVisible()
  await expect(page.getByText(/\(\d+ s\)/)).toBeVisible()

  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Analyze paper' })).toBeVisible()

  // The answer arriving late doesn't open the paper.
  release()
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: TITLE })).toHaveCount(0)
})
