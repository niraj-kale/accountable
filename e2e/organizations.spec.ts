import { expect, test } from './app.ts'
import {
  cells,
  dialog,
  heading,
  message,
  openRecord,
  openTable,
  panel,
  question,
  row,
  rows,
  search,
} from './helpers.ts'

test('add, find, sort, edit and delete organizations, and all of it is still there after a restart', async ({
  page,
  app,
}) => {
  await openTable(page, 'Organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.keyboard.type('Zebra Crossing Ltd')
  await dialog(page).getByRole('textbox', { name: 'Website' }).fill('zebra.example')
  await dialog(page).getByRole('textbox', { name: 'Industry' }).fill('Transport')
  await dialog(page).getByRole('textbox', { name: 'Notes' }).fill('Met at the fair.\nCall in spring.')
  await dialog(page).getByRole('button', { name: 'Add organization' }).click()
  await expect(message(page)).toContainText('Zebra Crossing Ltd added.')
  await expect(rows(page)).toHaveCount(26)

  await search(page).fill('TRANSPORT zebra')
  await expect(rows(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Edit Zebra Crossing Ltd' }).click()
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Zebra Couriers')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Zebra Couriers')).toContainText('zebra.example')
  await search(page).fill('')

  await heading(page, 'Name').getByRole('button').click()
  await expect(rows(page).first()).toContainText('Zebra Couriers')
  await heading(page, 'Open pipeline').getByRole('button').click()
  const values = (await cells(page, 6)).map((text) => Number(text.replace(/\D/g, '')))
  expect(values).toEqual([...values].sort((a, b) => a - b))

  await page.getByRole('button', { name: 'Delete Harbor Foods' }).click()
  await expect(question(page)).toContainText('Delete Harbor Foods?')
  await expect(question(page)).toContainText('3 linked contacts and 3 linked deals will stay, without an organization.')
  await question(page).getByRole('button', { name: 'Delete organization' }).click()
  await expect(message(page)).toContainText('Harbor Foods deleted.')
  await expect(row(page, 'Harbor Foods')).toHaveCount(0)

  await app.restart()
  await page.reload()
  await expect(rows(page)).toHaveCount(25)
  await expect(row(page, 'Zebra Couriers')).toHaveCount(1)
  await expect(row(page, 'Harbor Foods')).toHaveCount(0)
  await openTable(page, 'Contacts')
  await expect(row(page, 'Maria Lopez')).toHaveCount(1)
  await expect(row(page, 'Harbor Foods')).toHaveCount(0)
})

test("an organization's page shows what is linked, and can add either kind already linked", async ({ page }) => {
  await openRecord(page, 'Organizations', 'Harbor Foods')
  await expect(page).toHaveTitle('Harbor Foods | Accountable')
  await expect(panel(page, 'Details').getByRole('link', { name: 'harborfoods.example' })).toHaveAttribute(
    'href',
    'https://harborfoods.example',
  )
  await expect(panel(page, 'Contacts').getByRole('listitem')).toHaveCount(3)
  await expect(panel(page, 'Deals').getByRole('listitem')).toHaveCount(3)

  await panel(page, 'Contacts').getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await page.keyboard.type('Nadia Quill')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Contacts').getByRole('listitem').filter({ hasText: 'Nadia Quill' })).toBeVisible()

  await panel(page, 'Deals').getByRole('button', { name: 'Add deal' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await page.keyboard.type('Cold store sensors')
  await page.keyboard.press('Enter')
  await panel(page, 'Deals').getByRole('link', { name: 'Cold store sensors' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cold store sensors')
  await expect(page.getByRole('main').getByRole('link', { name: 'Harbor Foods' })).toBeVisible()
})

test('an organization can be edited and deleted from its own page', async ({ page }) => {
  await openRecord(page, 'Organizations', 'Summit Physio')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Summit Clinics')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Summit Clinics')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await question(page).getByRole('button', { name: 'Delete organization' }).click()
  await expect(page).toHaveURL('/organizations')
  await expect(rows(page)).toHaveCount(24)
})
