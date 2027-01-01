import { expect, test } from './app.ts'
import {
  boardFigure,
  card,
  cards,
  column,
  drag,
  hold,
  message,
  money,
  names,
  openBoard,
  openRecord,
  dialog,
  typeDate,
} from './helpers.ts'

test.beforeEach(({ page }) => openBoard(page))

test('a card dragged to another column stays where it was dropped', async ({ page }) => {
  await drag(page, card(page, 'New', 'Laptop rollout'), 'Negotiation', 0)
  const expected = [
    'Laptop rollout',
    'Annual renewal',
    'Practice system',
    'Fleet tracking',
    'Support contract',
    'Backup and recovery',
  ]
  expect(await names(page, 'Negotiation')).toEqual(expected)
  await expect(card(page, 'Negotiation', 'Laptop rollout')).toContainText('75%')
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect.poll(() => names(page, 'Negotiation')).toEqual(expected)
  expect(await names(page, 'New')).not.toContain('Laptop rollout')
})

test('a card can be dropped in the middle and at the end of another column', async ({ page }) => {
  await drag(page, card(page, 'New', 'Guest Wi-Fi'), 'Proposal', 2)
  await drag(page, card(page, 'New', 'Server move'), 'Proposal', 6)
  const expected = [
    'Booking system',
    'Support contract',
    'Guest Wi-Fi',
    'Network refresh',
    'Site office setup',
    'Tablet rollout',
    'Server move',
  ]
  expect(await names(page, 'Proposal')).toEqual(expected)
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect.poll(() => names(page, 'Proposal')).toEqual(expected)
})

test('a card can be moved up and down its own column', async ({ page }) => {
  await drag(page, card(page, 'Proposal', 'Tablet rollout'), 'Proposal', 0)
  await drag(page, card(page, 'Proposal', 'Booking system'), 'Proposal', 3)
  const expected = ['Tablet rollout', 'Support contract', 'Network refresh', 'Booking system', 'Site office setup']
  expect(await names(page, 'Proposal')).toEqual(expected)
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect.poll(() => names(page, 'Proposal')).toEqual(expected)
})

test('every total changes before the save finishes', async ({ page }) => {
  let letGo = () => {}
  const held = new Promise<void>((done) => (letGo = done))
  await page.route('**/move', async (route) => {
    await held
    await route.continue()
  })
  const total = (stage: 'New' | 'Won') => money(column(page, stage).locator('header p').first())
  const before = {
    new: await total('New'),
    won: await total('Won'),
    open: await money(boardFigure(page, 'Open pipeline')),
    expected: await money(boardFigure(page, 'Expected revenue')),
  }
  await drag(page, card(page, 'New', 'Laptop rollout'), 'Won', 0)
  expect(await total('New')).toBe(before.new - 27_500)
  expect(await total('Won')).toBe(before.won + 27_500)
  expect(await money(boardFigure(page, 'Open pipeline'))).toBe(before.open - 27_500)
  expect(await money(boardFigure(page, 'Expected revenue'))).toBe(before.expected - 2_750)
  await expect(message(page).getByText('Laptop rollout won.')).toHaveCount(0)
  letGo()
  await expect(message(page).getByText('Laptop rollout won.')).toBeVisible()
})

test('winning a deal closes it today and makes its contact a customer, and Undo puts everything back', async ({
  page,
  app,
}) => {
  const deal = async () => {
    const deals = await (await app.fetch('/api/deals')).json()
    return deals.find(
      (d: { name: string; stage: string; organization_name: string }) =>
        d.name === 'Meeting room screens' && d.organization_name === 'Alder & Finch',
    )
  }
  const before = await deal()
  const order = await names(page, 'Qualified')

  await drag(page, card(page, 'Qualified', 'Meeting room screens'), 'Won', 1)
  await expect(message(page)).toContainText('Meeting room screens won. Hugo Finch is now a customer.')
  await expect(card(page, 'Won', 'Meeting room screens')).toContainText('100%')
  await expect(card(page, 'Won', 'Meeting room screens')).toContainText('Oct 15, 2026')
  expect(await deal()).toMatchObject({ stage: 'Won', probability: 100, close_date: '2026-10-15' })

  const undo = message(page).getByRole('button', { name: 'Undo' })
  expect((await undo.boundingBox())!.height, 'Undo stays on one line').toBeLessThan(40)
  await undo.click()
  await expect.poll(() => names(page, 'Qualified')).toEqual(order)
  // Undoing a move is a change too
  expect(await deal()).toEqual({ ...before, changed_by: 'Sam Reed' })
})

test('Ctrl+Z while typing a date in a form leaves the deal that was just won alone', async ({ page }) => {
  await drag(page, card(page, 'Negotiation', 'Fleet tracking'), 'Won', 0)
  await expect(message(page).getByRole('button', { name: 'Undo' })).toBeVisible()
  await column(page, 'New').getByRole('button', { name: 'Add deal in New' }).click()
  await page.keyboard.type('Rooftop sensors')
  await typeDate(page, 'Close date', '12')
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.type('312026')
  await page.keyboard.press('Enter')
  await expect(card(page, 'New', 'Rooftop sensors')).toContainText('Dec 31, 2026')
  await expect(card(page, 'Won', 'Fleet tracking')).toBeVisible()
  await expect(cards(page, 'Negotiation').filter({ hasText: 'Fleet tracking' })).toHaveCount(0)
})

test('losing a deal can be undone, and an ordinary move has no message', async ({ page }) => {
  await drag(page, card(page, 'New', 'Guest Wi-Fi'), 'Lost', 0)
  await expect(message(page)).toContainText('Guest Wi-Fi lost.')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(card(page, 'New', 'Guest Wi-Fi')).toBeVisible()
  await expect(message(page).getByText('Guest Wi-Fi lost.')).toHaveCount(0)
  await drag(page, card(page, 'New', 'Guest Wi-Fi'), 'Qualified', 0)
  await expect(card(page, 'Qualified', 'Guest Wi-Fi')).toBeVisible()
  await expect(message(page).getByRole('button', { name: 'Undo' })).toHaveCount(0)
})

test('letting go outside the board, or pressing Escape, puts the card back', async ({ page }) => {
  const before = await names(page, 'New')
  await hold(page, card(page, 'New', 'Guest Wi-Fi'), { x: 40, y: 600 })
  await page.mouse.up()
  await expect.poll(() => names(page, 'New')).toEqual(before)
  await hold(page, card(page, 'New', 'Guest Wi-Fi'), { x: 700, y: 400 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(() => names(page, 'New')).toEqual(before)
})

test('late deals stand out', async ({ page }) => {
  await expect(card(page, 'Qualified', 'Till system upgrade')).toContainText('Late')
  await expect(card(page, 'New', 'Guest Wi-Fi')).not.toContainText('Late')
})

test('all six columns fit at 1280 pixels wide, and each scrolls on its own', async ({ page }) => {
  const box = await column(page, 'Lost').boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(1280)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800)

  await cards(page, 'Won').first().hover()
  await page.mouse.wheel(0, 3000)
  await expect(card(page, 'Won', 'Laptop rollout')).toBeVisible()
  await expect(cards(page, 'Won').filter({ hasText: 'Cedar Mill Brewing' })).toHaveCount(0)
  await expect(card(page, 'Lost', 'Workshop network')).toBeVisible()
})

test('a long column scrolls while a card is held near its end', async ({ page }) => {
  const box = (await column(page, 'Won').boundingBox())!
  await hold(page, card(page, 'New', 'Guest Wi-Fi'), { x: box.x + box.width / 2, y: box.y + box.height - 12 })
  const last = cards(page, 'Won').filter({ hasText: 'Stonebridge Motors' })
  await expect(last).toBeVisible({ timeout: 10_000 })
  await page.mouse.up()
  await expect(
    cards(page, 'Won').filter({ hasText: 'Guest Wi-Fi' }).filter({ hasText: 'Quayside Events' }),
  ).toBeVisible()
})

test("each column's Add button opens the form at its stage, and the new deal goes to the top", async ({ page }) => {
  await column(page, 'Proposal').getByRole('button', { name: 'Add deal in Proposal' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Stage' })).toHaveValue('Proposal')
  await expect(dialog(page).getByRole('textbox', { name: 'Probability of close' })).toHaveValue('50')
  await page.keyboard.type('Rooftop sensors')
  await dialog(page).getByRole('textbox', { name: 'Value' }).fill('9,500')
  await page.keyboard.press('Enter')
  await expect(card(page, 'Proposal', 'Rooftop sensors')).toContainText('$9,500')
  expect((await names(page, 'Proposal'))[0]).toBe('Rooftop sensors')
  await page.reload()
  await expect.poll(async () => (await names(page, 'Proposal'))[0]).toBe('Rooftop sensors')

  await page.locator('main header').getByRole('button', { name: 'Add deal', exact: true }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Stage' })).toHaveValue('New')
})

test('the columns are in order, and each shows its own totals and its cards in full', async ({ page, app }) => {
  type Deal = {
    id: number
    name: string
    stage: string
    organization_name: string
    value: number
    probability: number
    close_date: string
  }
  const deals: Deal[] = await (await app.fetch('/api/deals')).json()
  const dollars = (amount: number) => `$${amount.toLocaleString('en-US')}`
  const stages = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(
    stages.map((stage) => new RegExp(`^${stage}`)),
  )

  for (const stage of stages) {
    const mine = deals.filter((deal) => deal.stage === stage)
    const value = mine.reduce((sum, deal) => sum + deal.value, 0)
    const expected = Math.floor((mine.reduce((sum, deal) => sum + deal.value * deal.probability, 0) + 50) / 100)
    const header = column(page, stage).locator('header')
    await expect(header.getByRole('heading')).toHaveText(`${stage}${mine.length} deals`)
    await expect(header.locator('p')).toHaveText([dollars(value), `${dollars(expected)} expected`])

    const first = cards(page, stage).first()
    const id = Number(await first.getAttribute('data-deal'))
    const deal = mine.find((one) => one.id === id)!
    await expect(first.getByTitle(deal.name, { exact: true })).toBeVisible()
    await expect(first).toContainText(deal.organization_name)
    await expect(first).toContainText(dollars(deal.value))
    await expect(first).toContainText(`${deal.probability}%`)
    const date = new Date(deal.close_date).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
    await expect(first.getByText(date, { exact: true })).toBeVisible()
  }
})

test('six-figure amounts and full dates fit on a card at 1280 pixels wide', async ({ page, app }) => {
  const deals: { id: number; name: string }[] = await (await app.fetch('/api/deals')).json()
  const late = deals.find((deal) => deal.name === 'Fleet tracking')!
  const change = await app.fetch(`/api/deals/${late.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: 999_999, close_date: '2026-10-13' }),
  })
  expect(change.status).toBe(200)
  await page.reload()
  await expect(card(page, 'Negotiation', 'Fleet tracking')).toContainText('$999,999Oct 13, 2026')
  for (const figure of await page.locator('[data-deal] .figures, [data-deal] .figures *').all()) {
    expect(
      await figure.evaluate((element) => element.scrollWidth <= element.clientWidth),
      await figure.innerText(),
    ).toBe(true)
  }
})

test.describe('a deal that has been changed since it was won', () => {
  test.use({ expectedErrors: /status of 409/ })

  test('is left alone by Undo, which says why', async ({ page, app }) => {
    const moved = card(page, 'Qualified', 'Meeting room screens')
    const id = await moved.getAttribute('data-deal')
    await drag(page, moved, 'Won', 0)
    await expect(message(page)).toContainText('Meeting room screens won.')
    // As if from another tab
    const change = await app.fetch(`/api/deals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ close_date: '2026-10-14' }),
    })
    expect(change.status).toBe(200)

    await message(page).getByRole('button', { name: 'Undo' }).click()
    await expect(message(page).getByRole('alert')).toContainText(
      "This deal has changed since, so the move wasn't undone.",
    )
    await expect(card(page, 'Won', 'Meeting room screens')).toContainText('Oct 14, 2026')
    await openRecord(page, 'Contacts', 'Hugo Finch')
    await expect(page.locator('main header')).toContainText('Customer')
  })
})
