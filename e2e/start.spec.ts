import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'
import { answers, App, expect, Program, test, waitFor } from './app.ts'

const SECTIONS = [
  ['Organizations', '/organizations'],
  ['Contacts', '/contacts'],
  ['Deals', '/deals'],
  ['Pipeline', '/pipeline'],
  ['Dashboard', '/'],
] as const

test('the five sections are one click away, each at its own address', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Dashboard | Accountable')
  for (const [name, path] of SECTIONS) {
    await page.getByRole('navigation').getByRole('link', { name }).click()
    await expect(page).toHaveURL(path)
    await expect(page).toHaveTitle(`${name} | Accountable`)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
  }
})

test('refresh, back and forward work on every page', async ({ page }) => {
  await page.goto('/')
  for (const [name, path] of SECTIONS) {
    await page.getByRole('navigation').getByRole('link', { name }).click()
    await page.reload()
    await expect(page).toHaveURL(path)
    await expect(page).toHaveTitle(`${name} | Accountable`)
  }
  await page.goBack()
  await expect(page).toHaveTitle('Pipeline | Accountable')
  await page.goBack()
  await expect(page).toHaveTitle('Deals | Accountable')
  await page.goForward()
  await expect(page).toHaveTitle('Pipeline | Accountable')
})

test('an address that does not exist says so', async ({ page }) => {
  await page.goto('/invoices')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to the dashboard' }).click()
  await expect(page).toHaveTitle('Dashboard | Accountable')
})

test('npm run dev starts with sample data, and a second copy says the port is taken', async ({ browser }) => {
  test.setTimeout(45_000)
  const own = new App()
  await own.prepare()
  const first = new Program('npm', ['run', 'dev'], { env: own.env })
  let second: Program | undefined
  try {
    expect(existsSync(own.database)).toBe(false)
    await waitFor(() => answers(`${own.url}/api/meta`), 'npm run dev', 15)
    const context = await browser.newContext({ storageState: own.signedInState() })
    const page = await context.newPage()
    await page.goto(own.url)
    await expect(page).toHaveTitle('Dashboard | Accountable')
    await context.close()
    const meta = await (await own.fetch('/api/meta')).json()
    expect(meta.today).toBe('2026-10-15')
    expect(existsSync(own.database)).toBe(true)

    second = new Program('npm', ['run', 'dev'], { env: own.env })
    expect(await second.ended).not.toBe(0)
    expect(second.output).toMatch(new RegExp(`Port (${own.apiPort}|${own.webPort}) is already in use`))
    expect(first.running).toBe(true)

    // Whichever server fails first stops the other, so each is also tried alone.
    for (const [script, port] of [
      ['dev:api', own.apiPort],
      ['dev:web', own.webPort],
    ] as const) {
      second = new Program('npm', ['run', script], { env: own.env })
      expect(await second.ended).not.toBe(0)
      expect(second.output).toContain(`Port ${port} is already in use`)
    }
  } finally {
    await second?.stop()
    await first.stop()
    await own.stop()
  }
})

test('other computers cannot reach it', async ({ app }) => {
  const answers = (host: string, port: number) =>
    new Promise<boolean>((done) => {
      const socket = connect({ host, port, timeout: 2000 })
      const end = (reached: boolean) => {
        socket.destroy()
        done(reached)
      }
      socket
        .once('connect', () => end(true))
        .once('error', () => end(false))
        .once('timeout', () => end(false))
    })
  // This computer's addresses on its networks, which are what another computer would use. Without a network there are none.
  const addresses = Object.values(networkInterfaces())
    .flatMap((all) => all ?? [])
    .filter((one) => !one.internal && one.family === 'IPv4')
  for (const port of [app.apiPort, app.webPort]) {
    expect(await answers('127.0.0.1', port)).toBe(true)
    for (const { address } of addresses) expect(await answers(address, port), `${address}:${port}`).toBe(false)
  }
})
