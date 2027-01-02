/** The search box in the top bar. */
import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { expectOutlined } from './highlight.ts'
import { openTable, rows, search } from './helpers.ts'

const topSearch = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
const results = (page: Page) => page.getByRole('listbox')
const found = (page: Page, group: 'Organizations' | 'Contacts' | 'Deals') =>
  results(page).getByRole('group', { name: group }).getByRole('option')

// Part of a name, in a case it isn't written in, each from a different page
const RECORDS = [
  { group: 'Organizations', typed: 'ARBOR foo', name: 'Harbor Foods', from: '/', address: /\/organizations\/\d+$/ },
  { group: 'Contacts', typed: 'RIA lop', name: 'Maria Lopez', from: '/pipeline', address: /\/contacts\/\d+$/ },
  { group: 'Deals', typed: 'leet TRACK', name: 'Fleet tracking', from: '/organizations', address: /\/deals\/\d+$/ },
] as const

for (const { group, typed, name, from, address } of RECORDS) {
  for (const way of ['mouse', 'keyboard'] as const) {
    test(`finds one of the ${group.toLowerCase()} by part of its name, by ${way}`, async ({ page }) => {
      await page.goto(from)
      await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
      await topSearch(page).pressSequentially(typed)
      const option = found(page, group).filter({ hasText: name })
      await expect(option).toHaveCount(1)
      if (way === 'mouse') {
        await option.click()
      } else {
        await expect(results(page).getByRole('option')).toHaveCount(1)
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
      }
      await expect(page).toHaveURL(address)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toContainText(name)
      await expect(topSearch(page)).toHaveValue('')
      await expect(results(page)).toHaveCount(0)
    })
  }
}

test('Escape closes the list, and a search that matches nothing says so', async ({ page }) => {
  await page.goto('/')
  await topSearch(page).pressSequentially('harbor')
  await expect(results(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(results(page)).toHaveCount(0)
  await expect(page).toHaveURL('/')
  await topSearch(page).fill('zzz')
  await expect(page.getByText('Nothing matches "zzz".')).toBeVisible()
})

for (const mode of ['light', 'dark'] as const) {
  test(`the result the keyboard is on is outlined, in ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode })
    await page.goto('/')
    await topSearch(page).pressSequentially('an')
    await expect(found(page, 'Deals').first()).toBeVisible()
    const options = results(page).getByRole('option')
    for (const place of [0, 1]) {
      await page.keyboard.press('ArrowDown')
      await expectOutlined(options, options.nth(place))
    }
  })
}

test("a table's own search still looks in its other columns, and the top bar leaves it alone", async ({ page }) => {
  await openTable(page, 'Contacts')
  const all = await rows(page).count()
  // An organization's name: not part of any contact's name
  await topSearch(page).pressSequentially('harbor foods')
  await expect(found(page, 'Organizations')).toHaveCount(1)
  await expect(found(page, 'Contacts')).toHaveCount(0)
  // While the list is open, the page behind it is hidden from queries by role
  await page.keyboard.press('Escape')
  await expect(rows(page)).toHaveCount(all)

  await search(page).fill('harbor foods')
  await expect(rows(page).first()).toContainText('Harbor Foods')
  expect(await rows(page).count()).toBeLessThan(all)
})
