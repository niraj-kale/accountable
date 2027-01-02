/** Signing in, a sign-in that ends while the app is open, and who added each record. */
import type { Locator, Page } from '@playwright/test'
import { type App, expect, test } from './app.ts'
import {
  card,
  choose,
  dialog,
  drag,
  message,
  openBoard,
  openRecord,
  openTable,
  panel,
  row,
  typeDate,
} from './helpers.ts'
import { JO, type Person, SAM } from './supabase-stand-in.ts'

const ADDRESSES = [
  '/',
  '/organizations',
  '/contacts',
  '/deals',
  '/pipeline',
  '/organizations/1',
  '/contacts/1',
  '/deals/1',
  '/invoices',
]

const WRONG = "That email or password isn't right."
const UNREACHABLE = "Sign-in can't be reached. Check that you're online, then try again."

const signInButton = (screen: Page | Locator) => screen.getByRole('button', { name: 'Sign in' })

async function signIn(screen: Page | Locator, person: Person = SAM, password = person.password): Promise<void> {
  await screen.getByLabel('Email').fill(person.email)
  await screen.getByLabel('Password').fill(password)
  await signInButton(screen).click()
}

/** As when a sign-in's time is up and Supabase no longer renews it. */
async function endSignIn(page: Page, app: App): Promise<void> {
  app.standIn.endSignIns()
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('accountable-auth')!)
    localStorage.setItem('accountable-auth', JSON.stringify({ ...session, expires_at: 1 }))
  })
}

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('every address shows the sign-in screen, and the API refuses', async ({ page, app }) => {
    for (const address of ADDRESSES) {
      await page.goto(address)
      await expect(signInButton(page), address).toBeVisible()
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page).toHaveURL(address)
    }
    for (const path of ['/api/meta', '/api/organizations', '/api/contacts', '/api/deals', '/api/dashboard']) {
      expect((await fetch(`${app.url}${path}`)).status, path).toBe(401)
    }
  })

  test('signing in opens the address asked for, and lasts over a reload and into a new tab', async ({
    page,
    context,
  }) => {
    await page.goto('/contacts/1')
    await signIn(page)
    const contact = page.getByRole('main').getByRole('heading', { level: 1 })
    await expect(contact).toBeVisible()
    await expect(page).toHaveURL('/contacts/1')
    await page.reload()
    await expect(contact).toBeVisible()
    const tab = await context.newPage()
    await tab.goto('/deals')
    await expect(row(tab, 'Annual renewal')).toBeVisible()
  })

  test.describe('when sign-in fails', () => {
    test.use({ expectedErrors: /status of 400|ERR_CONNECTION_REFUSED/ })

    test('a wrong password or email is refused with one message', async ({ page }) => {
      await page.goto('/')
      await signIn(page, SAM, 'not the password')
      await expect(page.getByRole('alert')).toHaveText(WRONG)
      await signIn(page, { ...SAM, email: 'nobody@example.com' })
      await expect(page.getByRole('alert')).toHaveText(WRONG)
      await expect(page.getByRole('navigation')).toHaveCount(0)
    })

    test('it says when sign-in cannot be reached', async ({ page, app }) => {
      await page.goto('/')
      await expect(signInButton(page)).toBeVisible()
      await app.standIn.stop()
      try {
        await signIn(page)
        await expect(page.getByRole('alert')).toHaveText(UNREACHABLE)
      } finally {
        await app.standIn.start()
      }
      await signIn(page)
      await expect(page.getByRole('navigation')).toBeVisible()
    })
  })
})

test.describe('a reload while Supabase cannot renew the sign-in', () => {
  test.use({ expectedErrors: /ERR_CONNECTION_REFUSED|AuthRetryableFetchError|Failed to fetch/ })

  test('says sign-in cannot be reached, and stays signed in', async ({ page, app }) => {
    test.slow()
    await page.goto('/contacts')
    await expect(page.getByRole('navigation')).toBeVisible()
    await app.standIn.stop()
    try {
      await page.evaluate(() => {
        const session = JSON.parse(localStorage.getItem('accountable-auth')!)
        localStorage.setItem('accountable-auth', JSON.stringify({ ...session, expires_at: 1 }))
      })
      await page.reload()
      // Supabase's library tries for about half a minute before it gives up.
      await expect(page.getByRole('alert')).toHaveText(UNREACHABLE, { timeout: 45_000 })
      await expect(signInButton(page)).toHaveCount(0)
    } finally {
      await app.standIn.start()
    }
    await page.reload()
    await expect(page.getByRole('navigation')).toBeVisible()
  })
})

test.describe('a sign-in that ends while a form is open', () => {
  test.use({ expectedErrors: /status of 40[01]/ })

  test('is covered, and what was typed is there to save after signing in again', async ({ page, app }) => {
    await openTable(page, 'Contacts')
    await page.getByRole('button', { name: 'Add contact' }).click()
    await page.keyboard.type('Nadia Quill')
    await dialog(page).getByRole('textbox', { name: 'Job title' }).fill('Buyer')
    await endSignIn(page, app)
    await page.keyboard.press('Enter')

    const cover = page.getByRole('dialog', { name: 'Sign in' })
    await signIn(cover)
    await expect(cover).toHaveCount(0)
    await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue('Nadia Quill')
    await expect(dialog(page).getByRole('textbox', { name: 'Job title' })).toHaveValue('Buyer')
    await dialog(page).getByRole('button', { name: 'Add contact' }).click()
    await expect(row(page, 'Nadia Quill')).toContainText('Buyer')
    await expect(row(page, 'Nadia Quill')).toHaveCount(1)
  })
})

test('each record and timeline entry shows who added it, and who last changed it', async ({ page, app, browser }) => {
  const main = page.getByRole('main')
  const newest = panel(page, 'Timeline').getByRole('listitem').first()

  await openTable(page, 'Contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Nadia Quill')
  await page.keyboard.press('Enter')
  await openRecord(page, 'Contacts', 'Nadia Quill')
  await expect(main).toContainText(`Added by ${SAM.user_metadata.display_name}.`)
  await expect(main).not.toContainText('Last changed by')

  await openTable(page, 'Deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.keyboard.type('Zinc roof survey')
  await choose(page, 'Main contact', 'tom oka', /Tom Okafor/)
  await dialog(page).getByRole('textbox', { name: 'Value' }).fill('4000')
  await typeDate(page, 'Close date', '12/31/2026')
  await page.keyboard.press('Enter')
  await expect(message(page)).toContainText('Zinc roof survey added.')

  await openRecord(page, 'Deals', 'Zinc roof survey')
  await expect(main).toContainText('Added by Sam Reed.')
  await main.getByRole('textbox', { name: 'What happened' }).fill('Agreed a survey date')
  await page.getByRole('button', { name: 'Log call' }).click()
  await expect(newest).toContainText('Agreed a survey date')
  await expect(newest).toContainText('Sam Reed')

  await openBoard(page)
  await drag(page, card(page, 'New', 'Zinc roof survey'), 'Qualified', 0)
  await expect(card(page, 'Qualified', 'Zinc roof survey')).toBeVisible()
  await openRecord(page, 'Deals', 'Zinc roof survey')
  await expect(main).toContainText('Added by Sam Reed. Last changed by Sam Reed.')
  await expect(newest).toContainText('Moved from New to Qualified')
  await expect(newest).toContainText('Sam Reed')

  const context = await browser.newContext({ baseURL: app.url, storageState: app.signedInState(JO) })
  const other = await context.newPage()
  await openRecord(other, 'Contacts', 'Nadia Quill')
  await other.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog(other).getByRole('textbox', { name: 'Job title' }).fill('Buyer')
  await other.keyboard.press('Enter')
  await expect(other.getByRole('main')).toContainText(`Added by Sam Reed. Last changed by ${JO.email}.`)
  await context.close()

  await openRecord(page, 'Contacts', 'Nadia Quill')
  await expect(main).toContainText(`Added by Sam Reed. Last changed by ${JO.email}.`)
})
