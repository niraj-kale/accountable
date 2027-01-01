import { expect, test } from './app.ts'
import {
  card,
  cells,
  choose,
  dialog,
  heading,
  message,
  names,
  openBoard,
  openRecord,
  openTable,
  panel,
  question,
  row,
  rows,
  search,
  typeDate,
} from './helpers.ts'

test('add, find, sort, edit and delete deals, and all of it is still there after a restart', async ({ page, app }) => {
  await openTable(page, 'Deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.keyboard.type('Zinc roof survey')
  await choose(page, 'Main contact', 'tom oka', /Tom Okafor/)
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Northgate Logistics')
  await dialog(page).getByRole('combobox', { name: 'Stage' }).selectOption('Proposal')
  await dialog(page).getByRole('textbox', { name: 'Value' }).fill('$48,000')
  await typeDate(page, 'Close date', '12/31/2026')
  await page.keyboard.press('Enter')
  await expect(message(page)).toContainText('Zinc roof survey added.')

  await search(page).fill('zinc PROPOSAL northgate okafor')
  await expect(rows(page)).toHaveCount(1)
  expect((await rows(page).locator('td').allInnerTexts()).slice(0, 7)).toEqual([
    'Zinc roof survey',
    'Northgate Logistics',
    'Tom Okafor',
    'Proposal',
    '$48,000',
    '50%',
    'Dec 31, 2026',
  ])
  await page.getByRole('button', { name: 'Edit Zinc roof survey' }).click()
  await dialog(page).getByRole('textbox', { name: 'Value' }).fill('52000')
  await dialog(page).getByRole('textbox', { name: 'Probability of close' }).fill('65')
  await page.keyboard.press('Enter')
  await expect(rows(page)).toContainText(['$52,000'])
  await expect(rows(page)).toContainText(['65%'])

  await search(page).fill('')
  await heading(page, 'Stage').getByRole('button').click()
  const order = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
  const stages = (await cells(page, 4)).map((stage) => order.indexOf(stage))
  expect(stages).toEqual([...stages].sort((a, b) => a - b))

  await search(page).fill('zinc')
  await page.getByRole('button', { name: 'Delete Zinc roof survey' }).click()
  await expect(question(page)).toContainText('Nothing else will change.')
  await question(page).getByRole('button', { name: 'Delete deal' }).click()
  await search(page).fill('fleet tracking')
  await page.getByRole('button', { name: 'Edit Fleet tracking' }).first().click()
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Fleet tracking, phase 2')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Fleet tracking, phase 2')).toHaveCount(1)

  await app.restart()
  await openTable(page, 'Deals')
  await search(page).fill('zinc')
  await expect(page.getByText('No deals match "zinc".')).toBeVisible()
  await search(page).fill('phase 2')
  await expect(rows(page)).toHaveCount(1)
})

test('late deals are marked in the table and on their page', async ({ page }) => {
  await openTable(page, 'Deals')
  const late = rows(page).filter({ hasText: /Late/ })
  expect(await late.count()).toBeGreaterThanOrEqual(3)
  await late.first().getByRole('link').first().click()
  await expect(page.locator('main header')).toContainText('Late')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await typeDate(page, 'Close date', '10/15/2026')
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator('main header')).not.toContainText('Late')
})

test("the stage can be changed on a deal's page, and the change shows everywhere", async ({ page }) => {
  await openRecord(page, 'Deals', 'Meeting room screens')
  const stages = page.getByRole('group', { name: 'Stage' })
  await expect(stages.getByRole('button', { name: 'Qualified' })).toHaveAttribute('aria-pressed', 'true')
  await stages.getByRole('button', { name: 'Negotiation' }).click()
  await expect(stages.getByRole('button', { name: 'Negotiation' })).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page, 'Details')).toContainText('75%')
  await stages.getByRole('button', { name: 'Won' }).click()
  await expect(message(page)).toContainText('Meeting room screens won. Hugo Finch is now a customer.')
  await expect(panel(page, 'Details')).toContainText('100%')
  await expect(panel(page, 'Details')).toContainText('Oct 15, 2026')

  await page.getByRole('navigation').getByRole('link', { name: 'Pipeline' }).click()
  await expect(card(page, 'Won', 'Meeting room screens')).toBeVisible()
  expect((await names(page, 'Won'))[0]).toBe('Meeting room screens')
})

test('a deal shows its organization and main contact, and can be deleted from its page', async ({ page }) => {
  await openRecord(page, 'Deals', 'Annual renewal')
  await expect(panel(page, 'Details').getByRole('link', { name: 'Maria Lopez' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(question(page)).toContainText(/\d+ timeline entr(y|ies) will be deleted/)
  await question(page).getByRole('button', { name: 'Delete deal' }).click()
  await expect(page).toHaveURL('/deals')
  await openBoard(page)
  await expect(page.locator('[data-deal]').filter({ hasText: 'Annual renewal' })).toHaveCount(0)
})

test.describe('a deal added straight into Won', () => {
  test.use({ expectedErrors: /status of 422/ })

  test("can't close in the future, and makes its contact a customer", async ({ page }) => {
    await openTable(page, 'Deals')
    await page.getByRole('button', { name: 'Add deal' }).click()
    await page.keyboard.type('Window blinds')
    await choose(page, 'Main contact', 'hugo finch', /Hugo Finch/)
    await dialog(page).getByRole('combobox', { name: 'Stage' }).selectOption('Won')
    await expect(dialog(page).getByRole('textbox', { name: 'Probability of close' })).toHaveValue('100')
    await typeDate(page, 'Close date', '12/31/2026')
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toContainText("A won deal can't have a close date in the future.")
    await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue('Window blinds')

    await typeDate(page, 'Close date', '10/15/2026')
    await page.keyboard.press('Enter')
    await expect(message(page)).toContainText('Hugo Finch is now a customer.')
    await openRecord(page, 'Contacts', 'Hugo Finch')
    await expect(page.locator('main header')).toContainText('Customer')
  })
})
