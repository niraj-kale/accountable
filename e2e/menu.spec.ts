/** The menu under the person's initials: who is signed in, and signing out. */
import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { expectOutlined } from './highlight.ts'
import { initials, openRecord, question, rows, signOut, themeChoice, userMenu } from './helpers.ts'
import { JO, SAM } from './supabase-stand-in.ts'

const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in' })

/** As an hour later: the sign-in has to be renewed before anything else is loaded. */
async function renewOnReload(page: Page): Promise<void> {
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('accountable-auth')!)
    localStorage.setItem('accountable-auth', JSON.stringify({ ...session, expires_at: 1 }))
  })
  await page.reload()
}

test('shows the initials, and in the menu the name and email', async ({ page }) => {
  await page.goto('/')
  await expect(initials(page)).toHaveText('SR')
  await initials(page).click()
  await expect(page.getByText(SAM.user_metadata.display_name!, { exact: true })).toBeVisible()
  await expect(page.getByText(SAM.email, { exact: true })).toBeVisible()
})

test('takes the initials from the email of someone with no name', async ({ app, browser }) => {
  const context = await browser.newContext({ baseURL: app.url, storageState: app.signedInState(JO) })
  const page = await context.newPage()
  await page.goto('/')
  await expect(initials(page)).toHaveText('JP')
  await initials(page).click()
  await expect(page.getByText(JO.email, { exact: true })).toBeVisible()
  await context.close()
})

test('works with the keyboard alone, and gives it back to the button', async ({ page }) => {
  await page.goto('/')
  await initials(page).focus()
  await page.keyboard.press('Enter')
  await expect(userMenu(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(userMenu(page)).toHaveCount(0)
  await expect(initials(page)).toBeFocused()

  await page.keyboard.press('Enter')
  const focused = userMenu(page).locator(':focus')
  for (let presses = 0; presses < 4 && (await focused.textContent()) !== 'Dark'; presses++) {
    await page.keyboard.press('ArrowDown')
  }
  await expect(themeChoice(page, 'Dark')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

for (const mode of ['light', 'dark'] as const) {
  test(`the row the keyboard is on is outlined, the chosen one too, in ${mode}`, async ({ page }) => {
    // System is chosen, and follows this
    await page.emulateMedia({ colorScheme: mode })
    await page.goto('/')
    await initials(page).focus()
    await page.keyboard.press('Enter')
    const rows = userMenu(page).locator('[role^="menuitem"]')
    await expect(rows).toHaveCount(4)
    // Down through every row: Light, Dark, System, which is chosen, and Sign out
    await page.keyboard.press('Home')
    for (const name of ['Light', 'Dark', 'System', 'Sign out']) {
      await expectOutlined(rows, rows.filter({ hasText: name }))
      await page.keyboard.press('ArrowDown')
    }
  })
}

test('signing out affects this browser only', async ({ page, app, browser }) => {
  const context = await browser.newContext({ baseURL: app.url, storageState: app.signedInState(SAM) })
  const elsewhere = await context.newPage()
  await elsewhere.goto('/contacts')
  await expect(rows(elsewhere).first()).toBeVisible()

  await page.goto('/contacts')
  await signOut(page)
  await expect(signInButton(page)).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.reload()
  await expect(signInButton(page)).toBeVisible()

  await renewOnReload(elsewhere)
  await expect(rows(elsewhere).first()).toBeVisible()
  await context.close()
})

test('signing out covers the other open tabs', async ({ page, context }) => {
  await page.goto('/contacts')
  await expect(rows(page).first()).toBeVisible()
  const tab = await context.newPage()
  await tab.goto('/deals')
  await expect(rows(tab).first()).toBeVisible()
  await signOut(page)
  await expect(tab.getByRole('dialog', { name: 'Sign in' })).toBeVisible()
})

test('signing out asks first when something is typed', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  const description = page.getByRole('textbox', { name: 'What happened?' })
  await description.fill('Agreed the new price')

  await signOut(page)
  await expect(question(page)).toContainText('Leave without saving?')
  await question(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(question(page)).toHaveCount(0)
  await expect(description).toHaveValue('Agreed the new price')
  await expect(initials(page)).toBeVisible()

  await signOut(page)
  await question(page).getByRole('button', { name: 'Leave without saving' }).click()
  await expect(signInButton(page)).toBeVisible()
})
