import { expect, test } from './app.ts'
import {
  boardFigure,
  card,
  dialog,
  drag,
  message,
  money,
  openBoard,
  openRecord,
  openTable,
  panel,
  question,
  row,
  search,
} from './helpers.ts'

const NOT_SAVED = "This change wasn't saved. Check that Accountable is still running, then try again."

test.describe('when Accountable has stopped', () => {
  test.use({ expectedErrors: /status of 50\d|Failed to fetch|ERR_/ })

  test('a form keeps what was typed, and saves once it is running again', async ({ page, app }) => {
    await openTable(page, 'Contacts')
    await page.getByRole('button', { name: 'Add contact' }).click()
    await page.keyboard.type('Nadia Quill')
    await dialog(page).getByRole('textbox', { name: 'Job title' }).fill('Buyer')
    await app.stopApi()
    try {
      await page.keyboard.press('Enter')
      await expect(dialog(page).getByRole('alert')).toHaveText(NOT_SAVED)
      await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue('Nadia Quill')
      await expect(dialog(page).getByRole('textbox', { name: 'Job title' })).toHaveValue('Buyer')
    } finally {
      await app.startApi()
    }
    await dialog(page).getByRole('button', { name: 'Add contact' }).click()
    await expect(row(page, 'Nadia Quill')).toContainText('Buyer')
    await expect(row(page, 'Nadia Quill')).toHaveCount(1)
  })

  test('a dropped card and the totals go back, and it can be moved once it is running again', async ({ page, app }) => {
    await openBoard(page)
    const before = await money(boardFigure(page, 'Expected revenue'))
    await app.stopApi()
    try {
      await drag(page, card(page, 'Proposal', 'Site office setup'), 'Negotiation', 0)
      await expect(message(page).getByRole('alert')).toContainText(NOT_SAVED)
      await expect(card(page, 'Proposal', 'Site office setup')).toBeVisible()
      expect(await money(boardFigure(page, 'Expected revenue'))).toBe(before)
    } finally {
      await app.startApi()
    }
    await drag(page, card(page, 'Proposal', 'Site office setup'), 'Negotiation', 0)
    await expect(card(page, 'Negotiation', 'Site office setup')).toBeVisible()
    await page.reload()
    await expect(card(page, 'Negotiation', 'Site office setup')).toBeVisible()
  })

  test("a deal's stage goes back, and a deal that can't be deleted is still there", async ({ page, app }) => {
    await openRecord(page, 'Deals', 'Meeting room screens')
    const stage = (name: string) => page.getByRole('group', { name: 'Stage' }).getByRole('button', { name })
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const yes = question(page).getByRole('button', { name: 'Delete deal' })
    await expect(yes).toBeEnabled()
    await app.stopApi()
    try {
      await yes.click()
      await expect(question(page).getByRole('alert')).toHaveText(NOT_SAVED)
      await question(page).getByRole('button', { name: 'Cancel' }).click()
      await stage('Negotiation').click()
      await expect(message(page).getByRole('alert')).toContainText(NOT_SAVED)
      await expect(stage('Qualified')).toHaveAttribute('aria-pressed', 'true')
    } finally {
      await app.startApi()
    }
    await page.reload()
    await expect(stage('Qualified')).toHaveAttribute('aria-pressed', 'true')
  })

  test('a call keeps its text, and a follow-up is not marked done', async ({ page, app }) => {
    await openRecord(page, 'Contacts', 'Maria Lopez')
    const what = page.getByRole('main').getByRole('textbox', { name: 'What happened' })
    const followUp = panel(page, 'Timeline').getByRole('checkbox').first()
    await expect(followUp).not.toBeChecked()
    await app.stopApi()
    try {
      await followUp.click()
      await expect(message(page).getByRole('alert')).toContainText(NOT_SAVED)
      await expect(followUp).not.toBeChecked()
      await what.fill('Agreed the new price')
      await page.getByRole('button', { name: 'Log call' }).click()
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(NOT_SAVED)
      await expect(what).toHaveValue('Agreed the new price')
    } finally {
      await app.startApi()
    }
    await page.getByRole('button', { name: 'Log call' }).click()
    await expect(panel(page, 'Timeline').getByRole('listitem').first()).toContainText('Agreed the new price')
  })

  test('a follow-up marked done on the dashboard comes back', async ({ page, app }) => {
    await page.goto('/')
    const followUp = panel(page, 'Follow-ups').getByRole('listitem').filter({ hasText: 'Send the revised quote' })
    await expect(followUp).toBeVisible()
    await app.stopApi()
    try {
      await followUp.getByRole('checkbox').click()
      await expect(message(page).getByRole('alert')).toContainText(NOT_SAVED)
      await expect(followUp).toBeVisible()
    } finally {
      await app.startApi()
    }
  })

  test('a page that cannot load says so and can be tried again', async ({ page, app }) => {
    await openTable(page, 'Contacts')
    await app.stopApi()
    try {
      await page.getByRole('navigation').getByRole('link', { name: 'Deals' }).click()
      await expect(page.getByRole('heading', { name: "This page didn't load" })).toBeVisible({ timeout: 15_000 })
    } finally {
      await app.startApi()
    }
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(row(page, 'Annual renewal')).toBeVisible()
  })
})

test.describe('two tabs', () => {
  test.use({ expectedErrors: /status of 404/ })

  test('editing a record that was deleted in the other one says so', async ({ page, context }) => {
    await openTable(page, 'Contacts')
    await search(page).fill('chloe martin')
    await page.getByRole('button', { name: 'Edit Chloe Martin' }).click()
    await dialog(page).getByRole('textbox', { name: 'Job title' }).fill('Owner and buyer')

    const other = await context.newPage()
    await openRecord(other, 'Contacts', 'Chloe Martin')
    await other.getByRole('button', { name: 'Delete', exact: true }).click()
    await other.getByRole('alertdialog').getByRole('button', { name: 'Delete contact' }).click()
    await expect(other).toHaveURL('/contacts')

    await page.keyboard.press('Enter')
    await expect(dialog(page).getByRole('alert')).toHaveText('This contact no longer exists.')
    await expect(dialog(page).getByRole('textbox', { name: 'Job title' })).toHaveValue('Owner and buyer')
  })
})
