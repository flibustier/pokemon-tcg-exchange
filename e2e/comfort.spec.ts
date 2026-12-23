import { test, expect, type Page, type Route } from '@playwright/test'

const ONDINE = '6543210987654321'

const session = {
  friend_id: '1234567890123456',
  icon: '1',
  pseudo: 'Sacha',
  language: 'FRA',
  wanted: JSON.stringify([{ id: 'A1-227', count: 1 }]),
  giving: JSON.stringify([{ id: 'A2-157', count: 1 }]),
  rarity_rules: '[]',
  has_beta_access: false,
  accept_notifications: true,
}

const proposal = {
  friend_id: ONDINE,
  icon: '2',
  pseudo: 'Ondine',
  language: 'ENG',
  card_wanted: 'A1-227',
  count_available: 1,
  card_to_give: 'A2-157',
  other_user_date: '2026-11-20 10:00:00',
  other_last_seen: '2026-11-21 10:00:00',
}

const message = (text: string, sent: string) => ({
  from: ONDINE,
  to: 'me',
  message: text,
  sent,
  read: null,
})

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT',
  'access-control-allow-headers': 'authorization, content-type, x-client-id',
}

const mockApi = async (page: Page) => {
  // Nothing leaves the machine: no analytics hit, no call to a real server.
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  )
  await page.route('http://localhost:8090/**', (route: Route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const { pathname } = new URL(request.url())
    const answers: Record<string, unknown> = {
      '/user/session': session,
      '/user/proposals': [proposal],
      [`/user/messages/${ONDINE}`]: [
        message('And Bulbasaurus?', '2026-11-20 10:01:00'),
        message('Hi! Bulbasaur?', '2026-11-20 10:00:00'),
      ],
    }
    return route.fulfill({ json: answers[pathname] ?? [], headers: cors })
  })
}

const signIn = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('token', 'dGVzdEB0ZXN0LmZyOmhhc2g=')
    localStorage.setItem('user', '{"friend_id":"1234567890123456","pseudo":"Sacha","icon":"1"}')
  })

test.beforeEach(({ page }) => mockApi(page))

test.describe('the cards of a visitor', () => {
  test('the set picker closes with Escape, and shows a set the search was hiding', async ({
    page,
  }) => {
    await page.goto('/start')
    const search = page.getByPlaceholder('Search for card name')
    await search.fill('venusaur')
    await expect(page.locator('#SP1')).toBeHidden()

    const picker = page.locator('.modal')
    await page.locator('.set-current-logo').click()
    await expect(picker).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()

    await page.locator('.set-current-logo').click()
    await picker.locator('a[href="#SP1"]').click()
    await expect(search).toHaveValue('')
    await expect(page.locator('#SP1')).toBeInViewport()
  })

  test('the filters work with the keyboard', async ({ page }) => {
    await page.goto('/start')
    const common = page.locator('.rarities button').first()
    await common.focus()
    await page.keyboard.press('Enter')
    await expect(common).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#C2 .card').nth(2)).toBeHidden()
  })

  test('the cards keep most of the screen of a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.addInitScript(() => localStorage.setItem('wanted_cards', '{"C2-1":1}'))
    await page.goto('/start')
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('button', { name: 'Previous' })).toBeVisible()

    const heightOf = async (selector: string) =>
      (await page.locator(selector).boundingBox())?.height ?? 0
    const taken = (await heightOf('.set-header')) + (await heightOf('.aside'))
    expect(taken).toBeLessThan(664 / 2.4)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('an empty sign-in form is not in error', async ({ page }) => {
  await page.goto('/login')
  const email = page.locator('#email')
  const border = () => email.evaluate((input) => getComputedStyle(input).borderTopColor)
  const password = page.locator('#password')
  const neutral = await password.evaluate((input) => getComputedStyle(input).borderTopColor)
  await expect.poll(border).toBe(neutral)

  await email.pressSequentially('not an email')
  await password.focus()
  await expect.poll(border).not.toBe(neutral)
})

test.describe('the proposals', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await page.goto('/account/proposals')
  })

  test('say when a search finds nothing, without moving the filters', async ({ page }) => {
    await expect(page.locator('.exchange-tile')).toHaveCount(1)
    await page.getByPlaceholder('Search for card name').fill('zzz')
    await expect(page.locator('.no-results')).toBeVisible()
    await expect(page.locator('.exchange-tile')).toHaveCount(0)
  })

  test('show the whole cards, inside the screen of a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    const badge = await page.locator('.tile-title').boundingBox()
    const card = await page.locator('.exchange-tile .card-thumbnail').first().boundingBox()
    expect(card!.y).toBeGreaterThanOrEqual(badge!.y + badge!.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test('confirm that an ID is copied', async ({ page }) => {
    // Not every browser of the tests lets a page write to the clipboard
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text: string) => (document.title = text) },
      })
    })
    await page.getByTitle('Copy ID').click()
    await expect(page.locator('.copied')).toHaveText('Copied')
    await expect(page).toHaveTitle(ONDINE)
    await expect(page.locator('.copied')).toBeEmpty()
  })
})

test('a message shows the cards it names, whatever follows the name', async ({ page }) => {
  await signIn(page)
  await page.goto(`/account/messages/${ONDINE}`)
  const messages = page.locator('.chat-messages .message')
  await expect(messages).toHaveCount(2)
  await expect(messages.nth(0).locator('.card-thumbnail')).toHaveCount(1)
  await expect(messages.nth(1).locator('.card-thumbnail')).toHaveCount(0)
})
