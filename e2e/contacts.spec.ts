import { expect, test } from './app.ts'
import {
  cells,
  choose,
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

test('add, find, sort, edit and delete contacts, and all of it is still there after a restart', async ({
  page,
  app,
}) => {
  await openTable(page, 'Contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Zsófia Abara')
  await page.keyboard.press('Enter')
  await expect(message(page)).toContainText('Zsófia Abara added.')

  await search(page).fill('zsofia abara')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('Lead')
  await page.getByRole('button', { name: 'Edit Zsófia Abara' }).click()
  await dialog(page).getByRole('textbox', { name: 'Email' }).fill('zsofia@quayside.example')
  await dialog(page).getByRole('textbox', { name: 'Phone' }).fill('+1 555 0100')
  await dialog(page).getByRole('textbox', { name: 'Job title' }).fill('Events lead')
  await dialog(page).getByRole('combobox', { name: 'Status' }).selectOption('Qualified')
  await choose(page, 'Organization', 'Quayside Tours', 'Add "Quayside Tours"')
  await dialog(page).getByRole('button', { name: 'Save contact' }).click()
  await expect(rows(page)).toContainText(['Quayside Tours'])
  await expect(rows(page)).toContainText(['+1 555 0100'])

  await search(page).fill('')
  await heading(page, 'Email').getByRole('button').click()
  const emails = (await cells(page, 5)).filter(Boolean)
  expect(emails).toEqual([...emails].sort((a, b) => a.localeCompare(b)))
  await heading(page, 'Name').getByRole('button').click()
  await heading(page, 'Name').getByRole('button').click()
  await expect(rows(page).first()).toContainText('Zsófia Abara')

  await search(page).fill('maria lopez')
  await page.getByRole('button', { name: 'Delete Maria Lopez' }).click()
  await expect(question(page)).toContainText('Delete Maria Lopez?')
  await expect(question(page)).toContainText('3 linked deals will stay, without a main contact.')
  await expect(question(page)).toContainText('2 timeline entries will be deleted, including 1 open follow-up.')
  await question(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(rows(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Delete Maria Lopez' }).click()
  await question(page).getByRole('button', { name: 'Delete contact' }).click()
  await expect(page.getByText('No contacts match "maria lopez".')).toBeVisible()

  await app.restart()
  await openTable(page, 'Contacts')
  await search(page).fill('events lead qualified@')
  await expect(page.getByText('No contacts match')).toBeVisible()
  await search(page).fill('events quayside tours')
  await expect(rows(page)).toHaveCount(1)
  await search(page).fill('maria lopez')
  await expect(rows(page)).toHaveCount(0)
  await openTable(page, 'Organizations')
  await expect(row(page, 'Quayside Tours')).toHaveCount(1)
  await openTable(page, 'Deals')
  await search(page).fill('annual renewal')
  await expect(rows(page).first()).toBeVisible()
})

test('the status filter shows counts, and a contact added while it is on starts with that status', async ({ page }) => {
  await openTable(page, 'Contacts')
  const filter = page.getByRole('group', { name: 'Status' })
  await expect(filter.locator('label')).toHaveText([/All\s*60/, /Lead\s*28/, /Qualified\s*11/, /Customer\s*21/])
  await filter.getByText('Qualified').click()
  await expect(rows(page)).toHaveCount(11)
  expect(new Set(await cells(page, 2))).toEqual(new Set(['Qualified']))

  await page.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Status' })).toHaveValue('Qualified')
  await page.keyboard.type('Omar Vale')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Omar Vale')).toBeVisible()
  await expect(filter.locator('label')).toHaveText([/All\s*61/, /Lead\s*28/, /Qualified\s*12/, /Customer\s*21/])

  await filter.getByText('All').click()
  await page.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Status' })).toHaveValue('Lead')
})

test('opening a contact and going back keeps the search, filter, sorting and page', async ({ page }) => {
  await openTable(page, 'Contacts')
  await heading(page, 'Job title').getByRole('button').click()
  await heading(page, 'Job title').getByRole('button').click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(rows(page)).toHaveCount(10)
  const second = await cells(page, 1)
  await rows(page).first().click()
  await expect(page).toHaveURL(/\/contacts\/\d+$/)
  await page.goBack()
  await expect(rows(page)).toHaveCount(10)
  expect(await cells(page, 1)).toEqual(second)

  await page.getByRole('group', { name: 'Status' }).getByText('Customer').click()
  await search(page).fill('manager')
  const found = await cells(page, 1)
  expect(found.length).toBeGreaterThan(1)
  await rows(page).first().getByRole('link').click()
  await expect(page).toHaveURL(/\/contacts\/\d+$/)
  await page.goBack()
  await expect(search(page)).toHaveValue('manager')
  expect(await cells(page, 1)).toEqual(found)
  await expect(heading(page, 'Job title')).toHaveAttribute('aria-sort', 'descending')
  await page.reload()
  await expect(search(page)).toHaveValue('manager')
  expect(await cells(page, 1)).toEqual(found)
})

test("a contact's page shows their details and deals, and can add a deal already linked", async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await expect(page.getByRole('main').getByRole('banner').or(page.locator('main header')).first()).toContainText(
    'Customer',
  )
  await expect(panel(page, 'Details').getByRole('link', { name: 'Harbor Foods' })).toBeVisible()
  await expect(panel(page, 'Deals').getByRole('listitem')).toHaveCount(3)
  await panel(page, 'Deals').getByRole('button', { name: 'Add deal' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Main contact' })).toHaveValue('Maria Lopez')
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await page.keyboard.type('Second warehouse')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Deals').getByRole('listitem')).toHaveCount(4)
  await page.reload()
  await expect(panel(page, 'Deals').getByRole('link', { name: 'Second warehouse' })).toBeVisible()

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Maria Lopez-Reyes')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Maria Lopez-Reyes')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await question(page).getByRole('button', { name: 'Delete contact' }).click()
  await expect(page).toHaveURL('/contacts')
  await expect(message(page)).toContainText('Maria Lopez-Reyes deleted.')
})

test.describe('a record that is gone', () => {
  test.use({ expectedErrors: /404/ })
  for (const [path, title] of [
    ['/contacts/99999', 'This contact no longer exists'],
    ['/organizations/99999', 'This organization no longer exists'],
    ['/deals/99999', 'This deal no longer exists'],
    ['/contacts/maria', 'This contact no longer exists'],
  ] as const) {
    test(`${path} says so`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      await page.getByRole('main').getByRole('link').click()
      await expect(rows(page).first()).toBeVisible()
    })
  }
})
