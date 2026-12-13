import { expect, test, type Page, type Request } from '@playwright/test'
import { ASK_ENABLED } from '../shared/ask'
import { node, openSample } from './helpers'

// Ask the paper is turned off for now (shared/ask.ts); graph.spec.ts checks it's hidden.
test.skip(!ASK_ENABLED, 'Ask the paper is turned off')

test.beforeEach(async ({ page }) => openSample(page))

// A quote that's in the sample paper (page 4), and one that isn't.
const REAL_QUOTE = 'Participants in the long-sleep group recalled 23% more word pairs than the short-sleep group (p < 0.01).'
const MADE_UP_QUOTE = 'Sleep is the best medicine.'

// Answers /api/ask, failing the first `failures` calls. Keeps each request body.
async function mockAsk(page: Page, failures = 0) {
  const requests: Request[] = []
  await page.route('**/api/ask', (route) => {
    requests.push(route.request())
    if (requests.length <= failures) {
      return route.fulfill({ status: 503, json: { error: 'The AI model is busy right now.' } })
    }
    return route.fulfill({
      json: {
        answer: 'Students who slept longer remembered more.\n\nThe effect was about 23%.',
        citations: [
          { page: 1, quote: REAL_QUOTE },
          { page: 2, quote: MADE_UP_QUOTE },
        ],
      },
    })
  })
  return requests
}

const panel = (page: Page) => page.getByRole('complementary', { name: 'Ask the paper' })

test('asks a question and shows the answer with its passages checked', async ({ page }) => {
  const requests = await mockAsk(page)
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await panel(page).getByLabel('Your question').fill('What did they find?')
  await panel(page).getByLabel('Your question').press('Enter')

  await expect(panel(page).getByText('Students who slept longer remembered more.')).toBeVisible()
  const body = requests[0].postDataJSON()
  expect(body.question).toBe('What did they find?')
  expect(body.pages.length).toBeGreaterThan(1)

  // The real quote is checked against the paper and its page fixed; the made-up one is flagged.
  await expect(panel(page).getByText(REAL_QUOTE)).toBeVisible()
  await expect(panel(page).locator('.badge', { hasText: 'Page 4' })).toBeVisible()
  await expect(panel(page).locator('.badge', { hasText: 'Unverified' })).toHaveCount(1)

  // A follow-up sends the earlier turn along.
  await panel(page).getByLabel('Your question').fill('Why?')
  await panel(page).getByRole('button', { name: 'Ask', exact: true }).click()
  await expect.poll(() => requests.length).toBe(2)
  expect(requests[1].postDataJSON().history).toEqual([
    { question: 'What did they find?', answer: 'Students who slept longer remembered more.\n\nThe effect was about 23%.' },
  ])

  // Answers are kept for the paper.
  await page.reload()
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(panel(page).getByText('What did they find?')).toBeVisible()
})

test('"Explain this" on a node asks about that node', async ({ page }) => {
  const requests = await mockAsk(page)
  await node(page, 'c1').click()
  await page.getByRole('button', { name: 'Explain this' }).click()

  await expect(panel(page).getByText(/About Claim 1: Longer sleep improves/)).toBeVisible()
  await expect(panel(page).getByText('Students who slept longer remembered more.')).toBeVisible()
  expect(requests[0].postDataJSON().focus).toMatchObject({
    type: 'claim',
    label: 'Claim 1',
    text: 'Longer sleep improves next-day recall of newly learned material.',
    source: { page: 1 },
  })
})

test('a failed question can be tried again', async ({ page }) => {
  const requests = await mockAsk(page, 1)
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await panel(page).getByRole('button', { name: 'How was the study done?' }).click()

  await expect(panel(page).getByRole('alert')).toHaveText('The AI model is busy right now.')
  await panel(page).getByRole('button', { name: 'Try again' }).click()
  await expect(panel(page).getByText('Students who slept longer remembered more.')).toBeVisible()
  expect(requests).toHaveLength(2)
  await expect(panel(page).getByRole('alert')).toHaveCount(0)
})

test('Escape closes the panel', async ({ page }) => {
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(panel(page).getByLabel('Your question')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).not.toBeInViewport()
})
