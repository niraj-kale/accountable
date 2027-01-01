import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { openRecord } from './helpers.ts'

const LIGHT = 'rgb(240, 244, 245)'
const DARK = 'rgb(4, 35, 46)'

const toggle = (page: Page) => page.getByRole('button', { name: /^(Dark|Light) mode$/ })
const body = (page: Page) => page.locator('body')
const html = (page: Page) => page.locator('html')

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
    await expect(body(page)).toHaveCSS('background-color', LIGHT)
    await toggle(page).click()
    await expect(body(page)).toHaveCSS('background-color', DARK)
    await toggle(page).click()
    await expect(body(page)).toHaveCSS('background-color', LIGHT)
  })
}

test('the choice is remembered after a reload', async ({ page }) => {
  await page.goto('/')
  await toggle(page).click()
  await page.reload()
  await expect(toggle(page)).toHaveText('Light mode')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await toggle(page).click()
  await page.reload()
  await expect(toggle(page)).toHaveText('Dark mode')
  await expect(html(page)).not.toHaveAttribute('data-theme')
})

test('the app is light on a first visit, even when the device is set to dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(toggle(page)).toHaveText('Dark mode')
  await expect(body(page)).toHaveCSS('background-color', LIGHT)
})

test('a page in dark mode is marked dark before the app loads', async ({ page }) => {
  await page.goto('/')
  await toggle(page).click()
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/src/main.tsx', async (route) => {
    await held
    await route.continue()
  })
  await page.reload({ waitUntil: 'commit' })
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(toggle(page)).toHaveCount(0)
  release()
  await expect(toggle(page)).toBeVisible()
})

test('the toggle works with Enter and with Space', async ({ page }) => {
  await page.goto('/')
  await toggle(page).focus()
  await page.keyboard.press('Enter')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  // A second press within half a second does nothing, as everywhere in the app (GEN-8)
  await page.waitForTimeout(600)
  await page.keyboard.press('Space')
  await expect(html(page)).not.toHaveAttribute('data-theme')
})

test('switching keeps what was typed', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  const description = page.getByRole('textbox', { name: 'What happened?' })
  await description.fill('Agreed the new price')
  await toggle(page).click()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(description).toHaveValue('Agreed the new price')
})
