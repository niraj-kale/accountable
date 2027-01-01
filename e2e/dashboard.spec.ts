import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import {
  boardFigure,
  card,
  dialog,
  doubleClick,
  drag,
  message,
  money,
  openBoard,
  openRecord,
  openTable,
  panel,
  question,
  search,
  typeDate,
} from './helpers.ts'

const figure = (page: Page, name: string) => page.getByRole('main').locator('dl > div').filter({ hasText: name })
const amount = (page: Page, name: string) => money(figure(page, name).locator('dd > span').first())
const followUps = (page: Page) => panel(page, 'Follow-ups').getByRole('listitem')

/** The rows of a chart's hidden table, as text. */
const table = async (page: Page, name: string) => {
  const rows = page.getByRole('table', { name }).locator('tbody tr')
  await expect(rows.first()).toBeAttached()
  return Promise.all((await rows.all()).map((row) => row.locator('th, td').allTextContents()))
}

async function open(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/overdue|late/)
}

test('every figure and panel is there', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('main')).toContainText('Thursday, Oct 15, 2026')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '4 follow-ups are overdue and 3 deals are running late.',
  )
  await expect(figure(page, 'Revenue won this month')).toContainText('$66,000')
  await expect(figure(page, 'Revenue won this month')).toContainText('$53,000 last month')
  await expect(figure(page, 'Open pipeline')).toContainText('$518,800')
  await expect(figure(page, 'Open pipeline')).toContainText('23 open deals, 3 late')
  await expect(figure(page, 'Expected revenue')).toContainText('$227,915')
  await expect(figure(page, 'Win rate')).toContainText('63%')
  await expect(figure(page, 'Win rate')).toContainText('17 of 27 closed in 12 months')

  const revenue = await table(page, 'Revenue won by month')
  expect(revenue).toHaveLength(12)
  expect([revenue[0], revenue[11]]).toEqual([
    ['Nov 2025', '$14,000'],
    ['Oct 2026', '$66,000'],
  ])
  const wins = await table(page, 'Deals won by month')
  expect([wins[0], wins[11]]).toEqual([
    ['Nov 2025', '1'],
    ['Oct 2026', '2'],
  ])
  expect((await table(page, 'Open pipeline by stage'))[1]).toEqual(['Qualified', '$106,000', '$31,900', '6'])
  expect(await table(page, 'Sales funnel')).toEqual([
    ['New', '$1,120,300', ''],
    ['Qualified', '$933,500', '83%'],
    ['Proposal', '$779,000', '83%'],
    ['Negotiation', '$590,500', '76%'],
    ['Won', '$415,500', '70%'],
  ])
  await expect(panel(page, 'Recent activity').getByRole('listitem')).toHaveCount(10)
})

test('dates are written in full', async ({ page }) => {
  await open(page)
  for (const name of ['Follow-ups', 'Recent activity']) {
    const dates = await panel(page, name).locator('time').allInnerTexts()
    expect(dates.length).toBeGreaterThan(0)
    for (const date of dates) expect(date).toMatch(/^[A-Z][a-z]{2} \d{1,2}, 20\d\d$/)
  }
})

test('charts show exact figures on hover and by keyboard', async ({ page }) => {
  await open(page)
  for (const [name, expected] of [
    ['Revenue won by month', '$53,000'],
    ['Deals won by month', '2 deals won'],
  ] as const) {
    const chart = panel(page, name).locator('.recharts-wrapper')
    await chart.scrollIntoViewIfNeeded()
    const box = (await chart.boundingBox())!
    // September is the 11th of 12 months
    await page.mouse.move(box.x + box.width * 0.88, box.y + box.height / 2)
    await expect(chart).toContainText('Sep 2026')
    await expect(chart).toContainText(expected)
    await page.mouse.move(0, 0)
    await chart.locator('svg[role="application"]').focus()
    await page.keyboard.press('ArrowRight')
    await expect(chart).toContainText('Dec 2025')
  }
})

test('every deal, contact and follow-up opens its page', async ({ page }) => {
  for (const [name, link, path] of [
    ['Follow-ups', 'Agree a new signing date', /\/deals\/\d+$/],
    ['Follow-ups', 'Confirm the renewal price', /\/contacts\/\d+$/],
    ['Recent activity', 'Support contract', /\/deals\/\d+$/],
    ['Recent activity', 'Maria Lopez', /\/contacts\/\d+$/],
  ] as const) {
    await open(page)
    await panel(page, name).getByRole('link', { name: link }).first().click()
    await expect(page).toHaveURL(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/overdue/)
  }
})

test('the figures follow every change', async ({ page }) => {
  await open(page)
  const names = ['Revenue won this month', 'Open pipeline', 'Expected revenue'] as const
  const read = async () =>
    Object.fromEntries(await Promise.all(names.map(async (name) => [name, await amount(page, name)])))
  const backToDashboard = async () => {
    await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/overdue/)
    return read()
  }
  const start = await read()

  // An edit, to amounts that make the sums plain
  await openRecord(page, 'Deals', 'Meeting room screens')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const old = Number((await dialog(page).getByRole('textbox', { name: 'Value' }).inputValue()).replace(/\D/g, ''))
  const chance = Number(await dialog(page).getByRole('textbox', { name: 'Probability of close' }).inputValue())
  await dialog(page).getByRole('textbox', { name: 'Value' }).fill('10000')
  await dialog(page).getByRole('textbox', { name: 'Probability of close' }).fill('30')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Details')).toContainText('$10,000')
  const edited = await backToDashboard()
  expect(edited['Open pipeline']).toBe(start['Open pipeline']! - old + 10_000)
  expect(edited['Expected revenue']).toBe(start['Expected revenue']! - (old * chance) / 100 + 3_000)

  // A win
  await page.getByRole('navigation').getByRole('link', { name: 'Pipeline' }).click()
  await drag(page, card(page, 'Qualified', 'Meeting room screens'), 'Won', 0)
  await expect(message(page)).toContainText('Meeting room screens won.')
  const afterWin = await backToDashboard()
  expect(afterWin).toEqual({
    'Revenue won this month': start['Revenue won this month']! + 10_000,
    'Open pipeline': edited['Open pipeline']! - 10_000,
    'Expected revenue': edited['Expected revenue']! - 3_000,
  })
  await expect(figure(page, 'Win rate')).toContainText('18 of 28 closed in 12 months')
  await expect(panel(page, 'Recent activity').getByRole('listitem').first()).toContainText('Meeting room screens')
  expect((await table(page, 'Deals won by month'))[11]).toEqual(['Oct 2026', '3'])

  // A deletion
  await openTable(page, 'Deals')
  await search(page).fill('meeting room screens')
  await page.getByRole('button', { name: 'Delete Meeting room screens' }).click()
  await question(page).getByRole('button', { name: 'Delete deal' }).click()
  await expect(message(page)).toContainText('Meeting room screens deleted.')
  expect((await backToDashboard())['Revenue won this month']).toBe(start['Revenue won this month'])

  // A new follow-up, already overdue
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await page.getByRole('main').getByRole('textbox', { name: 'What happened' }).fill('Promised a price list')
  await typeDate(page, 'Follow-up date', '10/01/2026')
  await page.getByRole('button', { name: 'Log call' }).click()
  await expect(panel(page, 'Timeline').getByRole('listitem').first()).toContainText('Promised a price list')
  await backToDashboard()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '5 follow-ups are overdue and 3 deals are running late.',
  )
  await expect(followUps(page).first()).toContainText('Promised a price list')
  await expect(followUps(page).first()).toContainText('14 days late')
})

test('open pipeline and expected revenue agree with the board', async ({ page }) => {
  await open(page)
  const dashboard = [await amount(page, 'Open pipeline'), await amount(page, 'Expected revenue')]
  await openBoard(page)
  expect([await money(boardFigure(page, 'Open pipeline')), await money(boardFigure(page, 'Expected revenue'))]).toEqual(
    dashboard,
  )
})

test('show all follow-ups, mark one done and undo it', async ({ page }) => {
  await open(page)
  await expect(followUps(page)).toHaveCount(8)
  await page.getByRole('button', { name: 'Show all 11 follow-ups' }).click()
  await expect(followUps(page)).toHaveCount(11)
  await expect(panel(page, 'Follow-ups').getByRole('heading', { level: 3 })).toHaveText([
    /Overdue\s*4/,
    /Today\s*1/,
    /Next week\s*3/,
    /Later\s*3/,
  ])

  const mine = followUps(page).filter({ hasText: 'Send the revised quote' })
  await mine.getByRole('checkbox').hover()
  await expect(mine.getByRole('checkbox'), "pointing at the box doesn't make it look done").toHaveCSS(
    'background-color',
    'rgb(227, 234, 236)',
  )
  await mine.getByRole('checkbox').click()
  await expect(mine).toHaveCount(0)
  await expect(message(page)).toContainText('Send the revised quote marked done.')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '3 follow-ups are overdue and 3 deals are running late.',
  )
  await message(page).getByRole('button', { name: 'Undo' }).click()
  await expect(mine).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '4 follow-ups are overdue and 3 deals are running late.',
  )

  await mine.getByRole('checkbox').click()
  await expect(mine).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^3 follow-ups/)
  await page.reload()
  await expect(followUps(page).first()).toBeVisible()
  await expect(mine).toHaveCount(0)
})

test('a double click marks one follow-up done, not the one that moves up into its place', async ({ page }) => {
  await open(page)
  const [first, second] = await followUps(page).getByRole('link').allTextContents()
  const row = (name: string) => followUps(page).filter({ has: page.getByRole('link', { name, exact: true }) })
  await doubleClick(page, row(first!).getByRole('checkbox'))
  await expect(message(page)).toContainText(`${first} marked done.`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^3 follow-ups/)
  await expect(row(first!)).toHaveCount(0)
  await expect(row(second!)).toHaveCount(1)
  await expect(message(page)).not.toContainText(second!)

  // A click of its own still counts
  await row(second!).getByRole('checkbox').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^2 follow-ups/)
})

test('a follow-up marked done, then opened again in another tab, comes back', async ({ page, context }) => {
  await open(page)
  const mine = followUps(page).filter({ hasText: 'Send the revised quote' })
  await mine.getByRole('checkbox').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^3 follow-ups/)

  const other = await context.newPage()
  await openRecord(other, 'Deals', 'Till system upgrade')
  const entry = panel(other, 'Timeline').getByRole('listitem').filter({ hasText: 'Send the revised quote' })
  await expect(entry.getByRole('checkbox')).toBeChecked()
  await entry.getByRole('checkbox').uncheck()
  await expect(entry).toContainText('Overdue')
  await other.close()

  // What Chrome does when somebody comes back to a tab
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(mine).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^4 follow-ups/)
})
