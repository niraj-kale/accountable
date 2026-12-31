import { expect, test } from './app.ts'
import { card, dialog, panel, row } from './helpers.ts'

test.use({ records: 'empty' })

test('with no records, every screen says what will appear and offers the first one', async ({ page }) => {
  for (const [path, title, text, action] of [
    ['/', 'Nothing to show yet', 'Your follow-ups, pipeline and results will appear here.', 'Add contact'],
    ['/organizations', 'No organizations yet', 'Add the companies you sell to', 'Add organization'],
    ['/contacts', 'No contacts yet', 'Add the people you deal with, starting with your next call.', 'Add contact'],
    ['/deals', 'No deals yet', 'follow it from New to Won', 'Add deal'],
    ['/pipeline', 'No deals yet', 'a column for each stage', 'Add deal'],
  ] as const) {
    await page.goto(path)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: title })).toBeVisible()
    await expect(main).toContainText(text)
    await expect(main.getByRole('button')).toHaveCount(1)
    await main.getByRole('button', { name: action }).click()
    await expect(dialog(page).getByRole('heading', { name: action })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
  }
})

test('the first record of each kind can be added from there', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  await page.keyboard.type('Harbor Foods')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Harbor Foods')).toBeVisible()

  await page.getByRole('navigation').getByRole('link', { name: 'Contacts' }).click()
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Maria Lopez')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Maria Lopez')).toBeVisible()

  await page.getByRole('navigation').getByRole('link', { name: 'Pipeline' }).click()
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.keyboard.type('Harbor Foods renewal')
  await page.keyboard.press('Enter')
  await expect(card(page, 'New', 'Harbor Foods renewal')).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Deals' }).click()
  await expect(row(page, 'Harbor Foods renewal')).toBeVisible()
})

test('the dashboard keeps its shape with one contact and nothing else', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Maria Lopez')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing is overdue and no deals are running late.')
  await expect(panel(page, 'Follow-ups')).toContainText('No follow-ups to do.')
  await expect(panel(page, 'Recent activity')).toContainText('Nothing yet.')
  await expect(page.getByRole('main').locator('dl')).toContainText('None yet')
  await expect(panel(page, 'Revenue won by month').locator('.recharts-wrapper')).toBeVisible()
  await expect(panel(page, 'Deals won by month').locator('.recharts-wrapper')).toBeVisible()
  await expect(panel(page, 'Sales funnel')).toContainText('$0')
})
