/** Measured with 1,000 organizations, contacts and deals, in the same mode the app is used in. */
import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { card, cards, column, heading, hold, openBoard, openTable, rows, search } from './helpers.ts'

test.use({ records: 'big' })

// Automated build servers are slower than the laptop these limits are for.
const allow = process.env.CI ? 3 : 1

function report(what: string, value: number): void {
  test.info().annotations.push({ type: what, description: `${Math.round(value)} ms` })
  console.log(`    ${what}: ${Math.round(value)} ms`)
}

test.describe('the board', () => {
  test.beforeEach(({ page }) => openBoard(page))

  test('a card follows the pointer smoothly across the board', async ({ page }) => {
    const from = (await card(page, 'New', 'Support contract').boundingBox())!
    await hold(page, card(page, 'New', 'Support contract'), { x: from.x + 60, y: from.y + 80 })
    await page.evaluate(() => {
      const times: number[] = []
      const note = (now: number) => {
        times.push(now)
        requestAnimationFrame(note)
      }
      requestAnimationFrame(note)
      Object.assign(window, { frameTimes: times })
    })
    const started = Date.now()
    for (let elapsed = 0; elapsed < 2000; elapsed = Date.now() - started) {
      const across = elapsed / 2000
      await page.mouse.move(180 + across * 1000, 420 + Math.sin(across * 12) * 180)
    }
    const gaps = await page.evaluate(() => {
      const times = (window as unknown as { frameTimes: number[] }).frameTimes
      return times
        .slice(1)
        .map((time, i) => time - times[i]!)
        .sort((a, b) => a - b)
    })
    await page.keyboard.press('Escape')
    await page.mouse.up()
    const typical = gaps[Math.floor(gaps.length * 0.95)]!
    report(`95% of ${gaps.length} frames within`, typical)
    report('slowest frame', gaps.at(-1)!)
    expect(gaps.length).toBeGreaterThan(50 / allow)
    expect(typical).toBeLessThanOrEqual(25 * allow)
    expect(gaps.at(-1)).toBeLessThanOrEqual(100 * allow)
  })

  test('a dropped card is in place with new totals straight away', async ({ page }) => {
    const box = (await column(page, 'Won').boundingBox())!
    const id = await cards(page, 'New').nth(1).getAttribute('data-deal')
    await hold(page, cards(page, 'New').nth(1), { x: box.x + box.width / 2, y: box.y + 260 })
    await watchForDrop(page, id!)
    await page.mouse.up()
    const took = await page.evaluate(() => (window as unknown as { dropped: Promise<number> }).dropped)
    report('drop', took)
    expect(took).toBeLessThanOrEqual(100 * allow)
  })
})

/** Times from letting go of the mouse to the first frame with the card in Won and every total changed. */
async function watchForDrop(page: Page, id: string): Promise<void> {
  await page.evaluate((id) => {
    const won = document.querySelector('section[aria-label="Won"]')!
    const figures = () => [won.querySelector('header')!.textContent, document.querySelector('main dl')!.textContent]
    const before = figures()
    const dropped = new Promise<number>((done) => {
      window.addEventListener(
        'mouseup',
        () => {
          const start = performance.now()
          const look = () => {
            const landed = won.querySelector<HTMLElement>(`[data-deal="${id}"]`)
            const settled = landed && landed.style.position === 'absolute'
            if (settled && figures().every((text, i) => text !== before[i])) done(performance.now() - start)
            else requestAnimationFrame(look)
          }
          look()
        },
        { capture: true, once: true },
      )
    })
    Object.assign(window, { dropped })
  }, id)
}

/** Times from the next key or click to the first frame where what `selector` finds reads differently. */
async function watchText(page: Page, event: 'input' | 'click', selector: string): Promise<() => Promise<number>> {
  await page.evaluate(
    ({ event, selector }) => {
      const shown = () => [...document.querySelectorAll(selector)].map((element) => element.textContent).join()
      const before = shown()
      const changed = new Promise<number>((done) => {
        window.addEventListener(
          event,
          ({ timeStamp }) => {
            const look = () => {
              if (shown() !== before) done(performance.now() - timeStamp)
              else requestAnimationFrame(look)
            }
            requestAnimationFrame(look)
          },
          { capture: true, once: true },
        )
      })
      Object.assign(window, { changed })
    },
    { event, selector },
  )
  return () => page.evaluate(() => (window as unknown as { changed: Promise<number> }).changed)
}

// Two letters or digits that each change which rows come first
for (const [section, column, first, second] of [
  ['Organizations', 'Industry', '9', '7'],
  ['Contacts', 'Organization', '9', '7'],
  ['Deals', 'Value', 'e', 'r'],
] as const) {
  test(`searching, sorting and filtering ${section}`, async ({ page }) => {
    await openTable(page, section)
    const times: Record<string, number> = {}
    const time = async (what: string, event: 'input' | 'click', act: () => Promise<void>) => {
      const took = await watchText(page, event, 'main tbody')
      await act()
      times[what] = await took()
      report(`${section}, ${what}`, times[what])
    }
    await time('sort', 'click', () => heading(page, column).getByRole('button').click())
    await time('sort the other way', 'click', () => heading(page, column).getByRole('button').click())
    if (section === 'Contacts') {
      await time('filter', 'click', () => page.getByRole('group', { name: 'Status' }).getByText('Customer').click())
      await time('stop filtering', 'click', () => page.getByRole('group', { name: 'Status' }).getByText('All').click())
    }
    await search(page).focus()
    await time('search', 'input', () => page.keyboard.type(first))
    await time('search for more', 'input', () => page.keyboard.type(second))
    for (const [what, took] of Object.entries(times)) expect(took, what).toBeLessThanOrEqual(100 * allow)
  })
}

test("the top bar's search shows what it finds straight away", async ({ page }) => {
  await page.goto('/invoices')
  await page.getByRole('combobox', { name: 'Search organizations, contacts and deals' }).focus()
  const times: Record<string, number> = {}
  // Each letter changes which records come first
  for (const [what, letter] of [
    ['search', 'o'],
    ['search for more', 'r'],
  ] as const) {
    const took = await watchText(page, 'input', '[role="listbox"] [role="option"]')
    await page.keyboard.type(letter)
    times[what] = await took()
    report(`top bar, ${what}`, times[what])
  }
  for (const [what, took] of Object.entries(times)) expect(took, what).toBeLessThanOrEqual(100 * allow)
})

/** Times from a click to the first frame where something is on screen. */
async function timeToShow(page: Page, click: () => Promise<void>, selector: string): Promise<number> {
  await page.evaluate((selector) => {
    const shown = new Promise<number>((done) => {
      window.addEventListener(
        'click',
        ({ timeStamp }) => {
          const from = location.pathname
          const look = () => {
            if (location.pathname !== from && document.querySelector(selector)) done(performance.now() - timeStamp)
            else requestAnimationFrame(look)
          }
          requestAnimationFrame(look)
        },
        { capture: true, once: true },
      )
    })
    Object.assign(window, { shown })
  }, selector)
  await click()
  return page.evaluate(() => (window as unknown as { shown: Promise<number> }).shown)
}

test('opening every page', async ({ page }) => {
  const nav = (name: string) => () => page.getByRole('navigation').getByRole('link', { name }).click()
  const times: Record<string, number> = {}
  const time = async (what: string, click: () => Promise<void>, selector: string) => {
    times[what] = await timeToShow(page, click, selector)
    report(`open ${what}`, times[what])
  }
  await page.goto('/invoices')
  await time('the dashboard', nav('Dashboard'), 'section[aria-label="Sales funnel"]')
  await time('Organizations', nav('Organizations'), 'section[aria-label="Organizations"] tbody tr')
  await time('an organization', () => rows(page).first().getByRole('link').click(), 'section[aria-label="Deals"]')
  await time('Contacts', nav('Contacts'), 'section[aria-label="Contacts"] tbody tr')
  await time('a contact', () => rows(page).first().getByRole('link').click(), 'section[aria-label="Timeline"] li')
  await time('Deals', nav('Deals'), 'section[aria-label="Deals"] tbody tr')
  await time('a deal', () => rows(page).first().getByRole('link').click(), 'section[aria-label="Timeline"] li')
  await time('the pipeline', nav('Pipeline'), '[data-deal]')
  for (const [what, took] of Object.entries(times)) expect(took, what).toBeLessThanOrEqual(500 * allow)
})
