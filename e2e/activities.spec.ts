import { expect, test } from './app.ts'
import {
  column,
  dialog,
  message,
  openRecord,
  openTable,
  panel,
  question,
  row,
  rows,
  search,
  typeDate,
} from './helpers.ts'
import type { Page } from '@playwright/test'

const what = (page: Page) => page.getByRole('main').getByRole('textbox', { name: 'What happened' })
const entries = (page: Page) => panel(page, 'Timeline').getByRole('listitem')
const entry = (page: Page, text: string) => entries(page).filter({ hasText: text })

for (const [section, name] of [
  ['Contacts', 'Maria Lopez'],
  ['Deals', 'Annual renewal'],
] as const) {
  test(`log each type on one of the ${section.toLowerCase()}, with follow-ups`, async ({ page }) => {
    await openRecord(page, section, name)
    await expect(entries(page).first()).toBeVisible()
    const before = await entries(page).count()

    await what(page).fill('Agreed the new price')
    await page.getByRole('button', { name: 'In 3 days' }).click()
    await page.getByRole('textbox', { name: 'Next step' }).fill('Send the contract')
    await page.getByRole('button', { name: 'Log call' }).click()
    await expect(message(page)).toContainText('Call logged.')
    await expect(entries(page).first()).toContainText('Agreed the new price')
    await expect(entries(page).first()).toContainText('Follow up Oct 18, 2026')
    await expect(entries(page).first()).toContainText('Send the contract')

    await page.getByRole('radio', { name: 'Note' }).check({ force: true })
    await what(page).fill('Prefers mornings\nAsk about parking')
    await page.getByRole('button', { name: 'Log note' }).click()
    await expect(entries(page).first()).toContainText('Prefers mornings')

    await page.getByRole('radio', { name: 'Email' }).check({ force: true })
    await what(page).fill('Sent the brochure')
    await typeDate(page, 'Follow-up date', '12/31/2026')
    await page.getByRole('button', { name: 'Log email' }).click()
    await expect(entries(page).first()).toContainText('Sent the brochure')
    await expect(entries(page).first()).toContainText('Follow up Dec 31, 2026')
    await expect(entries(page)).toHaveCount(before + 3)

    await page.reload()
    await expect(entries(page)).toHaveCount(before + 3)
    await expect(entry(page, 'Agreed the new price')).toContainText('Call')
    await expect(entry(page, 'Agreed the new price').locator('time').first()).toHaveText('Oct 15, 2026')
  })
}

test('edit, mark done, mark not done and delete an activity', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await what(page).fill('Talked about delivery')
  await page.getByRole('button', { name: 'Tomorrow' }).click()
  await page.getByRole('button', { name: 'Log call' }).click()
  const mine = entry(page, 'Talked about delivery')

  await mine.getByRole('checkbox').check()
  await expect(mine.getByRole('checkbox')).toBeChecked()
  await page.reload()
  await expect(mine.getByRole('checkbox')).toBeChecked()
  await mine.getByRole('checkbox').uncheck()
  await page.reload()
  await expect(mine.getByRole('checkbox')).not.toBeChecked()

  await mine.getByRole('button', { name: 'Edit call' }).click()
  await expect(dialog(page).getByRole('textbox', { name: 'What happened' })).toBeFocused()
  await dialog(page).getByRole('textbox', { name: 'What happened' }).fill('Talked about delivery dates')
  await dialog(page).getByRole('button', { name: 'Next week' }).click()
  await dialog(page).getByRole('textbox', { name: 'Next step' }).fill('Confirm the van')
  await page.keyboard.press('Enter')
  await expect(entry(page, 'Talked about delivery dates')).toContainText('Follow up Oct 22, 2026')
  await expect(entry(page, 'Talked about delivery dates')).toContainText('Confirm the van')

  const count = await entries(page).count()
  await mine.getByRole('button', { name: 'Delete call' }).click()
  await question(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(entries(page)).toHaveCount(count)
  await mine.getByRole('button', { name: 'Delete call' }).click()
  await question(page).getByRole('button', { name: 'Delete call' }).click()
  await expect(entries(page)).toHaveCount(count - 1)
  await page.reload()
  await expect(entries(page).first()).toBeVisible()
  await expect(mine).toHaveCount(0)
})

test("a deal's entries, and its changes of stage, appear on its main contact's page with its name", async ({
  page,
}) => {
  await openRecord(page, 'Deals', 'Annual renewal')
  await what(page).fill('Walked through the renewal')
  await page.getByRole('button', { name: 'Log call' }).click()
  await expect(entry(page, 'Walked through the renewal')).toBeVisible()
  await page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Proposal' }).click()
  await expect(entries(page).first()).toContainText('Moved from Negotiation to Proposal')
  await expect(entries(page).first().getByRole('button')).toHaveCount(0)

  await panel(page, 'Details').getByRole('link', { name: 'Maria Lopez' }).click()
  await expect(entries(page).first()).toContainText('Moved from Negotiation to Proposal')
  await expect(entries(page).first().getByRole('link', { name: 'Annual renewal' })).toBeVisible()
  await expect(entry(page, 'Walked through the renewal').getByRole('link', { name: 'Annual renewal' })).toBeVisible()
})

test('Last activity on the Contacts table follows what is logged, but not changes of stage', async ({ page }) => {
  await openTable(page, 'Contacts')
  await search(page).fill('chloe martin')
  const last = rows(page).first().locator('td').nth(6)
  const before = await last.innerText()
  await page.goto('/pipeline')
  await expect(column(page, 'Qualified')).toContainText('Till system upgrade')
  await openRecord(page, 'Deals', 'Till system upgrade')
  await page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Proposal' }).click()
  await expect(entries(page).first()).toContainText('Moved from Qualified to Proposal')
  await openTable(page, 'Contacts')
  await search(page).fill('chloe martin')
  await expect(last).toHaveText(before)

  await openRecord(page, 'Deals', 'Till system upgrade')
  await what(page).fill('Left a voicemail')
  await page.getByRole('button', { name: 'Log call' }).click()
  await expect(entries(page).first()).toContainText('Left a voicemail')
  await openTable(page, 'Contacts')
  await expect(row(page, 'Chloe Martin').locator('td').nth(6)).toHaveText('Oct 15, 2026')
})

test('adding a contact and logging a call with a follow-up take few clicks', async ({ page }) => {
  let clicks = 0
  await page.exposeFunction('countClick', () => clicks++)
  await page.addInitScript(() => {
    addEventListener(
      'click',
      (event) => {
        if (event.isTrusted && event.detail > 0) void (window as unknown as { countClick: () => void }).countClick()
      },
      true,
    )
  })
  await openTable(page, 'Contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Nadia Quill')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Nadia Quill')).toBeVisible()
  expect(clicks).toBe(1)

  await row(page, 'Nadia Quill').getByRole('link').click()
  await expect(what(page)).toBeVisible()
  clicks = 0
  await what(page).click()
  await page.keyboard.type('Introduced Accountable')
  await page.getByRole('button', { name: 'Next week' }).click()
  await page.getByRole('button', { name: 'Log call' }).click()
  await expect(entry(page, 'Introduced Accountable')).toContainText('Follow up Oct 22, 2026')
  expect(clicks).toBeLessThanOrEqual(3)
})

test('text typed but not logged is not lost without asking', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await what(page).fill('Half a thought')
  await page.getByRole('navigation').getByRole('link', { name: 'Deals' }).click()
  await question(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(what(page)).toHaveValue('Half a thought')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await question(page).getByRole('button', { name: 'Delete contact' }).click()
  await expect(page).toHaveURL('/contacts')
  await expect(question(page)).toHaveCount(0)
})

test('text in the log form and in an open edit are both kept when Back is pressed', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await what(page).fill('Half a thought')
  await page
    .getByRole('button', { name: /^Edit (call|note|email)$/ })
    .first()
    .click()
  const editing = dialog(page).getByRole('textbox', { name: 'What happened' })
  await editing.fill('Half a change')
  await page.goBack()
  await expect(question(page)).toHaveCount(1)
  await question(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(editing).toHaveValue('Half a change')

  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await question(page).getByRole('button', { name: 'Leave without saving' }).click()
  await page.goBack()
  await question(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(what(page)).toHaveValue('Half a thought')
})

test('a follow-up is overdue in the timeline once its date has passed, until it is marked done', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  for (const [text, date] of [
    ['Due today', '10/15/2026'],
    ['Due yesterday', '10/14/2026'],
  ] as const) {
    await what(page).fill(text)
    await typeDate(page, 'Follow-up date', date)
    await page.getByRole('button', { name: 'Log call' }).click()
    await expect(entry(page, text)).toBeVisible()
  }
  await expect(entry(page, 'Due today')).not.toContainText('Overdue')
  await expect(entry(page, 'Due yesterday')).toContainText('Overdue')
  await entry(page, 'Due yesterday').getByRole('checkbox').check()
  await expect(entry(page, 'Due yesterday')).toContainText('Done')
  await expect(entry(page, 'Due yesterday')).not.toContainText('Overdue')
})
