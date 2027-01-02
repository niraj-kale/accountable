/** Light, Dark or System, chosen in the user menu. */
import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { chooseTheme, initials, openRecord, signOut, type Theme, themeChoice } from './helpers.ts'
import { SAM } from './supabase-stand-in.ts'

const LIGHT = 'rgb(240, 244, 245)'
const DARK = 'rgb(4, 35, 46)'

const body = (page: Page) => page.locator('body')
const html = (page: Page) => page.locator('html')
const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in' })

async function expectMode(page: Page, color: typeof LIGHT | typeof DARK): Promise<void> {
  await expect(body(page)).toHaveCSS('background-color', color)
  if (color === DARK) await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  else await expect(html(page)).not.toHaveAttribute('data-theme')
}

async function expectChosen(page: Page, theme: Theme): Promise<void> {
  await initials(page).click()
  await expect(themeChoice(page, theme)).toBeChecked()
  await page.keyboard.press('Escape')
}

const PAGES = [
  '/',
  '/organizations',
  '/contacts',
  '/deals',
  '/pipeline',
  '/organizations/1',
  '/contacts/1',
  '/deals/1',
  '/nowhere',
]
for (const path of PAGES) {
  test(`${path} switches to dark and back`, async ({ page }) => {
    await page.goto(path)
    await expectMode(page, LIGHT)
    await chooseTheme(page, 'Dark')
    await expectMode(page, DARK)
    await chooseTheme(page, 'Light')
    await expectMode(page, LIGHT)
  })
}

// Each choice is tried on a device set the other way, so that it can't pass by following the device
for (const [theme, device, color] of [
  ['Light', 'dark', LIGHT],
  ['Dark', 'light', DARK],
  ['System', 'dark', DARK],
] as const) {
  test(`${theme} is remembered after a reload and after signing out`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: device })
    await page.goto('/')
    // From another choice, so that choosing System changes something
    await chooseTheme(page, theme === 'Light' ? 'Dark' : 'Light')
    await chooseTheme(page, theme)
    await expectMode(page, color)
    await page.reload()
    await expectMode(page, color)
    await expectChosen(page, theme)

    await signOut(page)
    await expect(signInButton(page)).toBeVisible()
    await expectMode(page, color)
    await page.reload()
    await expect(signInButton(page)).toBeVisible()
    await expectMode(page, color)
    await page.getByLabel('Email').fill(SAM.email)
    await page.getByLabel('Password').fill(SAM.password)
    await signInButton(page).click()
    await expectChosen(page, theme)
    await expectMode(page, color)
  })
}

test('System is the default, and follows the device, also while the app is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expectMode(page, DARK)
  await expectChosen(page, 'System')
  await page.emulateMedia({ colorScheme: 'light' })
  await expectMode(page, LIGHT)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectMode(page, DARK)
})

for (const [saved, theme, device, color] of [
  ['light', 'Light', 'dark', LIGHT],
  ['dark', 'Dark', 'light', DARK],
] as const) {
  test(`a ${saved} choice saved before there was System is kept`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: device })
    await page.goto('/')
    await page.evaluate((saved) => localStorage.setItem('accountable-theme', saved), saved)
    await page.reload()
    await expectMode(page, color)
    await expectChosen(page, theme)
  })
}

for (const [chosen, device] of [
  ['Dark', 'light'],
  ['System', 'dark'],
] as const) {
  test(`a dark page is marked dark before the app loads, with ${chosen} chosen`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: device })
    await page.goto('/')
    await chooseTheme(page, chosen === 'Dark' ? 'Light' : 'Dark')
    await chooseTheme(page, chosen)
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    await page.route('**/src/main.tsx', async (route) => {
      await held
      await route.continue()
    })
    await page.reload({ waitUntil: 'commit' })
    await expect(html(page)).toHaveAttribute('data-theme', 'dark')
    await expect(initials(page)).toHaveCount(0)
    release()
    await expect(initials(page)).toBeVisible()
  })
}

test('switching keeps what was typed', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  const description = page.getByRole('textbox', { name: 'What happened?' })
  await description.fill('Agreed the new price')
  await chooseTheme(page, 'Dark')
  await expectMode(page, DARK)
  await expect(description).toHaveValue('Agreed the new price')
})

test.describe('the sign-in screen', () => {
  test.use({ signedIn: false })

  test('follows the device, and a saved choice before the device', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(signInButton(page)).toBeVisible()
    await expectMode(page, DARK)
    await page.emulateMedia({ colorScheme: 'light' })
    await expectMode(page, LIGHT)
    await page.evaluate(() => localStorage.setItem('accountable-theme', 'dark'))
    await page.reload()
    await expect(signInButton(page)).toBeVisible()
    await expectMode(page, DARK)
  })
})
