/** Saves a picture of every screen in test-results/screens, and checks what can be checked without eyes. */
import type { Page } from '@playwright/test'
import { join } from 'node:path'
import { expect, root, test } from './app.ts'
import { faintText } from './contrast.ts'
import {
  column,
  dialog,
  initials,
  openBoard,
  openRecord,
  openTable,
  panel,
  question,
  rows,
  type Stage,
  userMenu,
} from './helpers.ts'

const LISTS = ['/', '/organizations', '/contacts', '/deals', '/pipeline'] as const

const WIDTHS = [1280, 1440]

async function checkLoaded(page: Page, name: string, fullPage = true): Promise<void> {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  const width = page.viewportSize()!.width
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sideways, `${name} at ${width} doesn't scroll sideways`).toBeLessThanOrEqual(0)
  expect(await faintText(page), 'text that is hard to read').toEqual([])
  await page.screenshot({ path: join(root, 'test-results/screens', `${name}-${width}.png`), fullPage })
}

async function check(page: Page, path: string, name: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto(path)
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await checkLoaded(page, name, path !== '/pipeline')
  }
}

async function checkSignIn(page: Page, name: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await checkLoaded(page, name)
  }
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await checkReadable(page)
}

/** The top bar's results, with a row highlighted, and then the line for finding nothing. */
async function checkSearch(page: Page, name: string): Promise<void> {
  const box = page.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/')
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await box.pressSequentially('an')
    const list = page.getByRole('listbox')
    for (const group of ['Organizations', 'Contacts', 'Deals']) {
      await expect(list.getByRole('group', { name: group })).toBeVisible()
    }
    await expect(list.getByText(/^\d+ more$/).first()).toBeVisible()
    await page.keyboard.press('ArrowDown')
    // The list fades in
    await page.waitForTimeout(300)
    await checkLoaded(page, name, false)
    await box.fill('zzz')
    await expect(page.getByText('Nothing matches "zzz".')).toBeVisible()
    await checkReadable(page)
  }
}

/** The user menu, with the keyboard on one of its choices. */
async function checkMenu(page: Page, name: string): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/')
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await initials(page).click()
    await expect(userMenu(page)).toBeVisible()
    await page.keyboard.press('ArrowDown')
    // The menu fades in
    await page.waitForTimeout(300)
    await checkLoaded(page, name, false)
    await page.keyboard.press('Escape')
  }
}

const nameOf = (path: string) => (path === '/' ? 'dashboard' : path.slice(1).replace('/', '-'))

// Organization 3 has linked Qualified and Lost deals.
const PAGES = [...LISTS, '/organizations/1', '/organizations/3', '/contacts/1', '/deals/1']

/** The exact color, which shapes and charts use, then the label's background and text. */
type Colors = Record<Stage, [string, string, string]>

const MIDNIGHT = 'rgb(7, 59, 76)'
const WHITE = 'rgb(255, 255, 255)'
const SEA_MIST = 'rgb(205, 216, 219)'

const LIGHT: Colors = {
  New: ['rgb(6, 214, 160)', 'rgb(6, 214, 160)', MIDNIGHT],
  Qualified: ['rgb(255, 193, 69)', 'rgb(255, 193, 69)', MIDNIGHT],
  Proposal: ['rgb(247, 140, 107)', 'rgb(247, 140, 107)', MIDNIGHT],
  Negotiation: ['rgb(17, 138, 178)', 'rgb(14, 116, 151)', WHITE],
  Won: [MIDNIGHT, MIDNIGHT, WHITE],
  Lost: [SEA_MIST, SEA_MIST, MIDNIGHT],
}

const DARK: Colors = {
  ...LIGHT,
  Won: [SEA_MIST, SEA_MIST, MIDNIGHT],
  Lost: ['rgb(62, 92, 104)', 'rgb(62, 92, 104)', SEA_MIST],
}

async function checkColors(page: Page, colors: Colors): Promise<void> {
  const stages = Object.keys(colors) as Stage[]
  const label = (place: number, name: string) =>
    rows(page).locator(`td:nth-child(${place}) span`).getByText(name, { exact: true }).first()
  const checkLabel = async (place: number, name: string, [, background, text]: Colors[Stage]) => {
    await expect(label(place, name), name).toHaveCSS('background-color', background)
    await expect(label(place, name), name).toHaveCSS('color', text)
  }

  await openTable(page, 'Deals')
  for (const stage of stages) await checkLabel(4, stage, colors[stage])
  await openTable(page, 'Contacts')
  await checkLabel(2, 'Lead', colors.New)
  await checkLabel(2, 'Qualified', colors.Qualified)
  await checkLabel(2, 'Customer', colors.Won)
  await openBoard(page)
  for (const stage of stages)
    await expect(column(page, stage).locator('header i'), stage).toHaveCSS('background-color', colors[stage][0])
  await openRecord(page, 'Deals', 'Annual renewal')
  for (const stage of stages) {
    const button = page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: stage })
    await expect(button.locator('span'), stage).toHaveCSS('background-color', colors[stage][0])
  }
  await page.goto('/')
  const funnel = panel(page, 'Sales funnel').locator('div.rounded-md')
  // Lost deals aren't a step in the funnel
  for (const [place, stage] of stages.filter((stage) => stage !== 'Lost').entries())
    await expect(funnel.nth(place), stage).toHaveCSS('background-color', colors[stage][0])
  await expect(page.locator('.recharts-area-curve')).toHaveCSS('stroke', colors.Won[0])
  await expect(page.locator('.recharts-bar-rectangle path').first()).toHaveCSS('fill', colors.Won[0])
}

async function checkReadable(page: Page): Promise<void> {
  // Dialogs and messages fade in
  await page.waitForTimeout(300)
  expect(await faintText(page), 'text that is hard to read').toEqual([])
}

test.describe('with the sample records', () => {
  for (const path of PAGES) {
    test(path, ({ page }) => check(page, path, nameOf(path)))
  }

  test('the text in a form is easy to read, mistakes included', async ({ page }) => {
    await page.goto('/deals')
    await page.getByRole('button', { name: 'Add deal' }).click()
    await dialog(page).getByRole('textbox', { name: 'Value' }).fill('12.50')
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toContainText('Use whole dollars, without cents.')
    await checkReadable(page)
  })

  test('each stage and status has its color from the spec on every screen', ({ page }) => checkColors(page, LIGHT))

  test("the top bar's search list", ({ page }) => checkSearch(page, 'search'))

  test('the user menu', ({ page }) => checkMenu(page, 'menu'))

  test('the three brand fonts are used', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Instrument Serif/)
    await page.waitForLoadState('networkidle')
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [
        ...new Set(
          [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', '')),
        ),
      ]
    })
    expect(loaded.sort()).toEqual(['Instrument Sans Variable', 'Instrument Serif', 'JetBrains Mono Variable'])
  })
})

test.describe('with no records', () => {
  test.use({ records: 'empty' })
  for (const path of LISTS) {
    test(path, ({ page }) => check(page, path, `empty-${nameOf(path)}`))
  }
})

test.describe('signed out', () => {
  test.use({ signedIn: false, expectedErrors: /status of 400/ })
  test('the sign-in screen', ({ page }) => checkSignIn(page, 'sign-in'))
})

test.describe('in dark mode', () => {
  test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('accountable-theme', 'dark')))

  test.describe('signed out', () => {
    test.use({ signedIn: false, expectedErrors: /status of 400/ })
    test('the sign-in screen', async ({ page }) => {
      await checkSignIn(page, 'sign-in-dark')
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    })
  })

  test.describe('with the sample records', () => {
    for (const path of PAGES) {
      test(path, async ({ page }) => {
        await check(page, path, `${nameOf(path)}-dark`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      })
    }

    test('each stage and status has its color from the spec on every screen', ({ page }) => checkColors(page, DARK))

    test("the top bar's search list", ({ page }) => checkSearch(page, 'search-dark'))

    test('the user menu', ({ page }) => checkMenu(page, 'menu-dark'))

    test('a form with a mistake, a calendar and a pick list are easy to read', async ({ page }) => {
      await page.goto('/deals')
      await page.getByRole('button', { name: 'Add deal' }).click()
      await dialog(page).getByRole('textbox', { name: 'Value' }).fill('12.50')
      await page.keyboard.press('Enter')
      await expect(dialog(page)).toContainText('Use whole dollars, without cents.')
      await checkReadable(page)

      await dialog(page).getByRole('group', { name: 'Close date' }).getByRole('spinbutton').first().click()
      await checkReadable(page)
      await dialog(page).getByRole('button', { name: 'Choose close date' }).click()
      await expect(page.locator('[data-calendar]')).toBeVisible()
      await checkReadable(page)
      await page.keyboard.press('Escape')

      await dialog(page).getByRole('combobox', { name: 'Organization' }).click()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByRole('option').first()).toBeVisible()
      await checkReadable(page)
    })

    test('a delete question is easy to read', async ({ page }) => {
      await page.goto('/organizations')
      await page
        .getByRole('button', { name: /^Delete / })
        .first()
        .click()
      await expect(question(page)).toContainText('will')
      await checkReadable(page)
    })

    test('a message with Undo and a chart tooltip are easy to read', async ({ page }) => {
      await page.goto('/')
      await page
        .getByRole('checkbox', { name: /^Mark done/ })
        .first()
        .click()
      await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
      await checkReadable(page)
      await page.locator('.recharts-wrapper').first().hover()
      await expect(page.locator('.recharts-tooltip-wrapper').first()).toBeVisible()
      await checkReadable(page)
    })

    test('a chosen filter, activity type and quick date are easy to read', async ({ page }) => {
      await page.goto('/contacts')
      await page.getByRole('radio', { name: /^Lead/ }).check({ force: true })
      await checkReadable(page)
      await page.goto('/contacts/1')
      await page.getByText('Note', { exact: true }).first().click()
      await page.getByRole('button', { name: 'Tomorrow' }).click()
      await checkReadable(page)
    })

    test.describe('when saving fails', () => {
      test.use({ expectedErrors: /500/ })

      test('the message is easy to read', async ({ page }) => {
        await page.route('**/api/activities/*', (route) =>
          route.fulfill({ status: 500, json: { message: 'Not saved.', fields: {} } }),
        )
        await page.goto('/')
        await page
          .getByRole('checkbox', { name: /^Mark done/ })
          .first()
          .click()
        await expect(page.getByRole('alert')).toBeVisible()
        await checkReadable(page)
      })
    })
  })

  test.describe('with no records', () => {
    test.use({ records: 'empty' })
    for (const path of LISTS) {
      test(path, ({ page }) => check(page, path, `empty-${nameOf(path)}-dark`))
    }
  })
})
