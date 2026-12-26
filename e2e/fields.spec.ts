import { test, expect, type Page, type Route } from '@playwright/test'

const FRIENDS = { sacha: '1111222233334444', ondine: '2222333344445555' }

const session = {
  friend_id: '1234567890123456',
  icon: '1',
  pseudo: 'Pierre',
  language: 'FRA',
  wanted: JSON.stringify([{ id: 'A1-1', count: 1 }]),
  giving: JSON.stringify([{ id: 'A1-2', count: 1 }]),
  rarity_rules: '[]',
  has_beta_access: false,
  accept_notifications: true,
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT',
  'access-control-allow-headers': 'authorization, content-type, x-client-id',
}

const discussion = (friend_id: string, pseudo: string) => ({
  friend_id,
  pseudo,
  avatar: '',
  language: '',
  last_message: 'Hi',
  last_message_date: '2026-11-20 10:00:00',
  read: true,
  deleted: false,
})

type Sent = { path: string; body: Record<string, unknown> }

// Answers like the server, and returns what the app saved
const mockApi = async (
  page: Page,
  onSave?: (sent: Sent) => string | undefined,
  discussions: object[] = [
    discussion(FRIENDS.sacha, 'Sacha'),
    discussion(FRIENDS.ondine, 'Ondine'),
  ],
  mySession: object = session,
) => {
  const saved: Sent[] = []
  // Nothing leaves the machine: no analytics hit, no call to a real server.
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  )
  await page.route('http://localhost:8090/**', (route: Route) => {
    const request = route.request()
    const { pathname: path } = new URL(request.url())
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (request.method() === 'GET') {
      if (path === '/user/session') return route.fulfill({ json: mySession, headers: cors })
      if (path === '/user/discussions') {
        return route.fulfill({ json: discussions, headers: cors })
      }
      return route.fulfill({ json: [], headers: cors })
    }
    const sent = { path, body: request.postDataJSON() }
    const refusal = onSave?.(sent)
    if (refusal) return route.fulfill({ status: 400, body: refusal, headers: cors })
    if (path === '/user/locale') return route.fulfill({ body: 'updated', headers: cors })
    saved.push(sent)
    const created = request.method() === 'POST' || path === '/user/messages'
    return route.fulfill({ body: created ? 'created' : 'updated', headers: cors })
  })
  return saved
}

const signIn = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('token', 'dGVzdEB0ZXN0LmZyOmhhc2g=')
    localStorage.setItem(
      'user',
      '{"friend_id":"1234567890123456","pseudo":"Pierre","icon":"1","language":"FRA"}',
    )
  })

const countOf = (page: Page, set: string, index: number) =>
  page.locator(`#${set} .card`).nth(index).locator('input')

// Once the session is there, the counts are the server's
const openWishlist = async (page: Page) => {
  const discussions = page.waitForResponse('**/user/discussions')
  await page.goto('/account/wishlist')
  await discussions
}

test.describe('a count', () => {
  for (const { typed, kept } of [
    { typed: '2.5', kept: 2 },
    { typed: '300', kept: 255 },
  ]) {
    test(`typed ${typed} is saved as ${kept}, and the next cards too`, async ({ page }) => {
      await signIn(page)
      const saved = await mockApi(page)
      await openWishlist(page)

      const first = countOf(page, 'C2', 0)
      await first.click()
      await first.pressSequentially(typed)
      const second = countOf(page, 'C2', 1)
      await second.click()
      await second.pressSequentially('1')
      await expect(first).toHaveValue(String(kept))

      await expect
        .poll(() => Object.fromEntries(saved.map(({ body }) => [body.id, body.count])))
        .toEqual({ 'C2-1': kept, 'C2-2': 1 })
      await expect(page.locator('.save-error')).toHaveCount(0)
    })
  }

  test('never goes under zero', async ({ page }) => {
    await signIn(page)
    await mockApi(page)
    await openWishlist(page)

    const count = countOf(page, 'C2', 0)
    await count.click()
    await count.pressSequentially('-3')
    await count.blur()
    await expect(count).not.toHaveValue(/-/)
  })

  test('kept from before by a visitor is put right', async ({ page }) => {
    await mockApi(page)
    await page.addInitScript(() =>
      localStorage.setItem('wanted_cards', '{"C2-1":2.5,"C2-2":-3,"C2-3":1}'),
    )
    await page.goto('/start')
    await expect(countOf(page, 'C2', 0)).toHaveValue('2')
    await expect(countOf(page, 'C2', 1)).toHaveValue('0')
    await expect(countOf(page, 'C2', 2)).toHaveValue('1')
  })
})

test.describe('a message not sent', () => {
  test('stays in its conversation, and comes back with it', async ({ page }) => {
    await signIn(page)
    const saved = await mockApi(page)
    await page.goto(`/account/messages/${FRIENDS.sacha}`)

    const field = page.locator('.chat-input input')
    const open = (name: string) => page.locator('.discussion-item', { hasText: name }).click()
    await field.fill('For Sacha only')
    await open('Ondine')
    await expect(field).toHaveValue('')
    await field.fill('Hi Ondine')
    await field.press('Enter')
    await expect(field).toHaveValue('')

    await open('Sacha')
    await expect(field).toHaveValue('For Sacha only')
    await page.reload()
    await expect(field).toHaveValue('For Sacha only')
    expect(saved.map(({ body }) => body)).toEqual([{ to: FRIENDS.ondine, message: 'Hi Ondine' }])
  })
})

test.describe('a conversation', () => {
  // Two accounts of the same person, and Ondine
  const discussions = [
    { ...discussion(FRIENDS.sacha, 'Sacha'), player_id: 'player-new' },
    { ...discussion(FRIENDS.sacha, 'Old Sacha'), player_id: 'player-old' },
    { ...discussion(FRIENDS.ondine, 'Ondine'), player_id: 'player-ondine' },
  ]

  test('is with an account, whatever its friend ID', async ({ page }) => {
    await signIn(page)
    const saved = await mockApi(page, undefined, discussions)
    await page.goto('/account/messages')
    await expect(page).toHaveURL(/\/account\/messages\/player-new$/)

    await page.locator('.discussion-item', { hasText: 'Old Sacha' }).click()
    await expect(page).toHaveURL(/\/account\/messages\/player-old$/)
    await expect(page.locator('.discussion-item.active')).toHaveText(/Old Sacha/)
    const field = page.locator('.chat-input input')
    await field.fill('Hi')
    await field.press('Enter')
    await expect(field).toHaveValue('')
    expect(saved.map(({ body }) => body)).toEqual([{ to: 'player-old', message: 'Hi' }])
  })

  test('opens from an old link, with its draft', async ({ page }) => {
    await signIn(page)
    await page.addInitScript(
      ([id]) => {
        if (sessionStorage.getItem('drafted')) return
        sessionStorage.setItem('drafted', '1')
        localStorage.setItem('draft_messages', JSON.stringify({ [id]: 'Not sent yet' }))
      },
      [FRIENDS.ondine],
    )
    await mockApi(page, undefined, discussions)
    await page.goto(`/account/messages/${FRIENDS.ondine}`)

    await expect(page).toHaveURL(/\/account\/messages\/player-ondine$/)
    await expect(page.locator('.chat-input input')).toHaveValue('Not sent yet')
    await expect(page.locator('.chat-header')).toContainText('2222-3333-4444-5555')
  })

  test('with a deleted account keeps its address, and is read-only', async ({ page }) => {
    await signIn(page)
    await mockApi(page, undefined, [
      { ...discussion('deleted-42', ''), player_id: 'player-gone', deleted: true },
    ])
    await page.goto('/account/messages/player-gone')
    await expect(page.locator('.chat-header').getByText('Deleted player')).toBeVisible()
    await expect(page.locator('.chat-input')).toHaveCount(0)
  })
})

test.describe('settings', () => {
  const NEW_ID = '4444555566667777'
  const friendID = (page: Page) => page.locator('#friendId')
  const save = (page: Page) => page.locator('.friend-form button[type="submit"]').click()
  const keptID = (page: Page) =>
    page.evaluate(() => JSON.parse(localStorage.getItem('user')!).friend_id)

  test('change the friend ID', async ({ page }) => {
    await signIn(page)
    const saved = await mockApi(page)
    await page.goto('/account/settings')

    await friendID(page).fill('4444-5555-6666-7777')
    await save(page)
    await expect(page.getByRole('button', { name: 'Saved!' })).toBeVisible()
    expect(saved.map(({ path }) => path)).toEqual(['/user/friend_id', '/user/'])
    expect(saved[0].body).toEqual({ friend_id: NEW_ID })
    expect(await keptID(page)).toBe(NEW_ID)
  })

  test('let a digit in the middle of the friend ID be fixed', async ({ page }) => {
    await signIn(page)
    await mockApi(page)
    await page.goto('/account/settings')
    await expect(friendID(page)).toHaveValue(session.friend_id)

    await friendID(page).evaluate((input: HTMLInputElement) => {
      input.focus()
      input.setSelectionRange(2, 4)
    })
    await page.keyboard.type('99')
    await expect(friendID(page)).toHaveValue('1299567890123456')
  })

  test('save nothing when the friend ID is refused', async ({ page }) => {
    await signIn(page)
    const reason = 'this friend ID is already used by another account'
    const saved = await mockApi(page, ({ path }) =>
      path === '/user/friend_id' ? reason : undefined,
    )
    await page.goto('/account/settings')

    await friendID(page).fill(NEW_ID)
    await save(page)
    await expect(page.locator('.friend-form [role="alert"]')).toContainText(reason)
    expect(saved).toEqual([])
    expect(await keptID(page)).toBe(session.friend_id)
  })

  // The browser keeps the former one until the session is there
  test('do not send back a friend ID changed elsewhere', async ({ page }) => {
    await signIn(page)
    const saved = await mockApi(page, undefined, [], { ...session, friend_id: NEW_ID })
    await page.goto('/account/settings')
    await expect(friendID(page)).toHaveValue(NEW_ID)

    await save(page)
    await expect(page.getByRole('button', { name: 'Saved!' })).toBeVisible()
    expect(saved.map(({ path }) => path)).toEqual(['/user/'])
    expect(await keptID(page)).toBe(NEW_ID)
  })

  test('wait for the email to be confirmed to change the friend ID', async ({ page }) => {
    await signIn(page)
    await mockApi(page, undefined, [], { ...session, email_status: 'pending' })
    await page.goto('/account/settings')
    await expect(friendID(page)).toBeDisabled()
    await expect(page.getByText('confirm your email to change your friend ID')).toBeVisible()
  })

  test('say why the server refuses them, and do not keep them', async ({ page }) => {
    await signIn(page)
    const reason = 'pseudonym is more than 14 characters'
    await mockApi(page, ({ path }) => (path === '/user/' ? reason : undefined))
    await page.goto('/account/settings')

    await page.locator('#pseudo').fill('ポケモンだよ')
    await page.locator('.friend-form button[type="submit"]').click()
    await expect(page.locator('.friend-form [role="alert"]')).toContainText(reason)
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('user')!).pseudo)).toBe(
      'Pierre',
    )
  })

  const askForBeta = async (page: Page) => {
    await page.goto('/account/settings')
    await page.getByText('Access beta features').click()
    await expect(page).toHaveURL(/\/account\/beta$/)
    await expect(page.locator('.gh-btn')).toHaveAttribute(
      'href',
      'https://github.com/flibustier/pokemon-tcg-exchange',
    )
    await page.locator('#accessCode').fill('friend')
    await page.locator('.form button[type="submit"]').click()
  }

  test('lead to the star on GitHub, which opens the beta', async ({ page }) => {
    await signIn(page)
    const saved = await mockApi(page)
    await askForBeta(page)

    await expect(page).toHaveURL(/\/account\/settings$/)
    await expect(page.getByLabel('Access beta features')).toBeChecked()
    expect(saved.map(({ body }) => body.has_beta_access)).toEqual([true])
  })

  test('warn when the beta could not be saved', async ({ page }) => {
    await signIn(page)
    await mockApi(page, ({ path }) => (path === '/user/' ? 'ko' : undefined))
    await askForBeta(page)

    await expect(page.locator('.save-error')).toBeVisible()
  })
})

test.describe('a friend ID', () => {
  for (const typed of [
    '4444-5555-6666-7777',
    '4444 5555 6666 7777',
    '４４４４５５５５６６６６７７７７',
  ]) {
    test(`is taken as ${typed}`, async ({ page }) => {
      await mockApi(page)
      await page.addInitScript(() => {
        localStorage.setItem('wanted_cards', '{"C2-1":1}')
        localStorage.setItem('giving_cards', '{"C2-2":1}')
      })
      await page.goto('/start')
      await page.getByRole('button', { name: 'Next' }).click()
      await page.getByRole('button', { name: 'Next' }).click()

      const field = page.locator('#friendId')
      await field.fill(typed)
      await expect(field).toHaveValue('4444555566667777')
      expect(await field.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(true)
    })
  }
})
