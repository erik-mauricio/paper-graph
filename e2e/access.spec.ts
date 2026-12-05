import { expect, test, type Page } from '@playwright/test'

const CODE = 'study-2026'

// Answers /api/access like a server with ACCESS_CODE set, and records the code
// each request to /api/related carries.
async function lockedServer(page: Page) {
  const sent: (string | undefined)[] = []
  await page.route('**/api/access', (route) =>
    route.fulfill({ status: route.request().headers()['x-access-code'] === CODE ? 204 : 401 }),
  )
  await page.route('**/api/related', (route) => {
    sent.push(route.request().headers()['x-access-code'])
    return route.fulfill({ status: 500, json: { error: 'not needed here' } })
  })
  return sent
}

test('asks for the access code, then remembers it', async ({ page }) => {
  const sent = await lockedServer(page)
  await page.goto('/?sample')
  await expect(page.getByRole('heading', { name: 'Enter your access code' })).toBeVisible()

  await page.getByLabel('Access code').fill('wrong')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('alert')).toHaveText(/didn't work/)

  await page.getByLabel('Access code').fill(CODE)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('.react-flow__node-argument').first()).toBeVisible()

  // API calls carry the code (the Overview loads related work).
  await page.getByRole('tab', { name: 'Overview' }).click()
  await expect.poll(() => sent.at(-1)).toBe(CODE)

  // Not asked again after a reload.
  await page.reload()
  await expect(page.locator('.react-flow__node-argument').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Enter your access code' })).toHaveCount(0)
})

test('opens straight away when the server needs no code', async ({ page }) => {
  await page.route('**/api/access', (route) => route.fulfill({ status: 204 }))
  await page.goto('/?sample')
  await expect(page.locator('.react-flow__node-argument').first()).toBeVisible()
})
