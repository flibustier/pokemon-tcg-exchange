import { test, expect, type Page, type Route } from '@playwright/test'

const REPOSITORY = 'flibustier/pokemon-tcg-exchange'

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT',
  'access-control-allow-headers': 'authorization, content-type, x-client-id',
}

const session = {
  friend_id: '1234567890123456',
  icon: '1',
  pseudo: 'Pierre',
  language: 'FRA',
  wanted: '[]',
  giving: '[]',
  rarity_rules: '[]',
  has_beta_access: false,
  accept_notifications: true,
}

const stars = (route: Route, ...repositories: string[]) =>
  route.fulfill({ json: repositories.map((full_name) => ({ full_name })), headers: cors })

// The names of the players who got the access, and those GitHub was asked about
const openBeta = async (page: Page, onStars: (route: Route) => unknown) => {
  const granted: unknown[] = []
  const asked: string[] = []
  await page.clock.install()
  await page.addInitScript(() => {
    localStorage.setItem('token', 'dGVzdEB0ZXN0LmZyOmhhc2g=')
    localStorage.setItem(
      'user',
      '{"friend_id":"1234567890123456","pseudo":"Pierre","icon":"1","language":"FRA"}',
    )
  })
  // Nothing leaves the machine: no analytics hit, no call to a real server.
  await page.context().route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  )
  await page.route('https://api.github.com/**', (route) => {
    asked.push(new URL(route.request().url()).pathname)
    return onStars(route)
  })
  await page.route('http://localhost:8090/**', (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (request.method() === 'GET') {
      const isSession = new URL(request.url()).pathname === '/user/session'
      return route.fulfill({ json: isSession ? session : [], headers: cors })
    }
    const body = request.postDataJSON()
    if (body.has_beta_access) granted.push(body.github_username)
    return route.fulfill({ body: 'updated', headers: cors })
  })
  await page.goto('/account/beta')
  return { granted, asked }
}

const submitName = async (page: Page, name: string) => {
  await page.locator('#username').fill(name)
  await page.getByRole('button', { name: 'Submit' }).click()
}

const goToGitHub = async (page: Page) => {
  const opened = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Star pokemon-tcg-exchange on GitHub' }).click()
  await (await opened).close()
}

const waiting = (page: Page) => page.getByText('Checking GitHub Stargazers')

test.describe('the star on GitHub', () => {
  test('is found among those of the player', async ({ page }) => {
    const { granted, asked } = await openBeta(page, (route) => stars(route, 'a/b', REPOSITORY))
    await submitName(page, ' @sacha ')

    await expect.poll(() => granted).toEqual(['sacha'])
    expect(asked).toEqual(['/users/sacha/starred'])
  })

  test('is found while the player waits', async ({ page }) => {
    let given = false
    const { granted, asked } = await openBeta(page, (route) =>
      given ? stars(route, REPOSITORY) : stars(route),
    )
    await goToGitHub(page)
    await submitName(page, 'sacha')
    await expect(waiting(page)).toBeVisible()
    await expect.poll(() => asked.length).toBe(1)

    given = true
    await page.clock.runFor(5000)
    await expect.poll(() => granted).toEqual(['sacha'])
  })

  test('is asked for when the player did not give it', async ({ page }) => {
    const { granted } = await openBeta(page, (route) => stars(route, 'a/b'))
    await submitName(page, 'sacha')

    await expect(page.locator('.form-error')).toBeVisible()
    await page.clock.runFor(61_000)
    expect(granted).toEqual([])
  })

  for (const { problem, answer } of [
    {
      problem: 'refuses to answer',
      answer: (route: Route) => route.fulfill({ status: 403, json: {}, headers: cors }),
    },
    { problem: 'is down', answer: (route: Route) => route.abort() },
    { problem: 'never answers', answer: () => {} },
  ]) {
    test(`is taken for granted after a minute when GitHub ${problem}`, async ({ page }) => {
      const { granted } = await openBeta(page, answer)
      await submitName(page, 'sacha')
      await expect(waiting(page)).toBeVisible()

      await page.clock.runFor(55_000)
      await expect(waiting(page)).toBeVisible()
      expect(granted).toEqual([])
      await page.clock.runFor(6000)
      await expect.poll(() => granted).toEqual(['sacha'])
    })
  }

  test('is no longer awaited once cancelled', async ({ page }) => {
    const { granted } = await openBeta(page, (route) => route.abort())
    await submitName(page, 'sacha')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.clock.runFor(61_000)
    await expect(page.locator('#username')).toBeVisible()
    expect(granted).toEqual([])
  })
})
