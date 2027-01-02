import { expect, type Locator, type Page } from '@playwright/test'

export type Stage = 'New' | 'Qualified' | 'Proposal' | 'Negotiation' | 'Won' | 'Lost'

export const column = (page: Page, stage: Stage) => page.getByRole('region', { name: stage, exact: true })
export const cards = (page: Page, stage: Stage) => column(page, stage).locator('[data-deal]')
export const card = (page: Page, stage: Stage, name: string) => cards(page, stage).filter({ hasText: name }).first()

/** The names in a column, from the top down. Only the cards in view are drawn. */
export const names = (page: Page, stage: Stage) => cards(page, stage).locator('strong').allTextContents()

export async function openBoard(page: Page): Promise<void> {
  await page.goto('/pipeline')
  await expect(page.locator('[data-deal]').first()).toBeVisible()
}

async function middle(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Picks a card up with the mouse and holds it over a point. */
export async function hold(page: Page, from: Locator, to: { x: number; y: number }, steps = 12): Promise<void> {
  const start = await middle(from)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 2 })
  await page.mouse.move(to.x, to.y, { steps })
  // One more small move, once the library has worked out where everything is
  await page.mouse.move(to.x + 1, to.y, { steps: 2 })
  await page.waitForTimeout(150)
}

/** Drags a card to a place in a column, counting from 0 at the top. */
export async function drag(page: Page, from: Locator, stage: Stage, place: number): Promise<void> {
  const header = await column(page, stage).locator('header').boundingBox()
  if (!header) throw new Error('Not on screen')
  await hold(page, from, { x: header.x + header.width / 2, y: header.y + header.height + place * 86 + 38 })
  await page.mouse.up()
  await expect(page.locator('[data-rfd-draggable-id][style*="fixed"]')).toHaveCount(0)
}

export async function money(locator: Locator): Promise<number> {
  return Number((await locator.innerText()).replace(/[^0-9]/g, ''))
}

/** The board's own figures. */
export const boardFigure = (page: Page, name: 'Open pipeline' | 'Expected revenue') =>
  page.getByRole('main').locator('dl > div').filter({ hasText: name }).locator('dd')

export const message = (page: Page) => page.getByRole('region', { name: /Messages/ })

export type Section = 'Organizations' | 'Contacts' | 'Deals'

/** The rows of a table, without its headings. */
export const rows = (page: Page) => page.getByRole('main').getByRole('table').locator('tbody tr')
export const row = (page: Page, text: string | RegExp) => rows(page).filter({ hasText: text })
export const search = (page: Page) => page.getByRole('searchbox')
export const heading = (page: Page, name: string) => page.getByRole('columnheader', { name })
export const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

/** One column of a table, from the top down. */
export const cells = (page: Page, place: number) => rows(page).locator(`td:nth-child(${place})`).allInnerTexts()

export async function openTable(page: Page, section: Section): Promise<void> {
  await page.goto(`/${section.toLowerCase()}`)
  await expect(rows(page).first()).toBeVisible()
}

/** Finds a record in its table and opens it. */
export async function openRecord(page: Page, section: Section, name: string): Promise<void> {
  await openTable(page, section)
  await search(page).fill(name)
  await page.getByRole('main').getByRole('link', { name, exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
}

/** The button with the signed-in person's initials, at the right of the top bar. */
export const initials = (page: Page) => page.getByRole('banner').locator('button[aria-haspopup]')
export const userMenu = (page: Page) => page.getByRole('menu')
export type Theme = 'Light' | 'Dark' | 'System'
export const themeChoice = (page: Page, theme: Theme) => userMenu(page).getByRole('menuitemradio', { name: theme })

export async function chooseTheme(page: Page, theme: Theme): Promise<void> {
  await initials(page).click()
  await themeChoice(page, theme).click()
  // The list may stay open after a choice
  await page.keyboard.press('Escape')
  await expect(userMenu(page)).toHaveCount(0)
}

export async function signOut(page: Page): Promise<void> {
  await initials(page).click()
  await userMenu(page).getByRole('menuitem', { name: 'Sign out' }).click()
}

/** The open form, or the question on top of it. */
export const dialog = (page: Page) => page.getByRole('dialog')
export const question = (page: Page) => page.getByRole('alertdialog')

/** Types in a box that finds records, then chooses one from its list. */
export async function choose(page: Page, label: string, text: string, option: string | RegExp = text): Promise<void> {
  await dialog(page).getByRole('combobox', { name: label }).fill(text)
  await page.getByRole('option', { name: option }).first().click()
}

/** Types a date a part at a time, as in 12/31/2026. */
export async function typeDate(page: Page, label: string, text: string): Promise<void> {
  await page.getByRole('group', { name: label }).getByRole('spinbutton').first().click()
  await page.keyboard.type(text.replaceAll('/', ''))
}

/**
 * A double click as a person does it, with a gap long enough for the page to change in between. More
 * clicks than two stay in the same place, whatever is there by then.
 */
export async function doubleClick(page: Page, target: Locator, gap = 150, clicks = 2): Promise<void> {
  const { x, y } = await middle(target)
  await page.mouse.move(x, y)
  const chrome = await page.context().newCDPSession(page)
  // The page is told when each press happened, because a slow computer would stretch the gap.
  const started = Date.now()
  for (let clickCount = 1; clickCount <= clicks; clickCount++) {
    if (clickCount > 1) await page.waitForTimeout(gap)
    const timestamp = (started + (clickCount - 1) * gap) / 1000
    const press = { x, y, button: 'left', clickCount, timestamp } as const
    await chrome.send('Input.dispatchMouseEvent', { ...press, type: 'mousePressed', buttons: 1 })
    await chrome.send('Input.dispatchMouseEvent', { ...press, type: 'mouseReleased', buttons: 0 })
  }
  await chrome.detach()
  // Long enough for the second click to have done something
  await page.waitForTimeout(300)
}

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
}

/** A key pressed twice as a person does it. Like doubleClick, it tells the page when each press happened. */
export async function pressTwice(page: Page, name: keyof typeof KEYS, gap = 150): Promise<void> {
  const chrome = await page.context().newCDPSession(page)
  const started = Date.now()
  for (const press of [0, 1]) {
    if (press > 0) await page.waitForTimeout(gap)
    const timestamp = (started + press * gap) / 1000
    await chrome.send('Input.dispatchKeyEvent', { ...KEYS[name], type: 'keyDown', timestamp })
    await chrome.send('Input.dispatchKeyEvent', { ...KEYS[name], type: 'keyUp', timestamp })
  }
  await chrome.detach()
  // Long enough for the second press to have done something
  await page.waitForTimeout(300)
}
