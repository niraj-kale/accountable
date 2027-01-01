/** Saves a picture of every screen in test-results/screens, and checks what can be checked without eyes. */
import type { Page } from '@playwright/test'
import { join } from 'node:path'
import { expect, root, test } from './app.ts'
import { faintText } from './contrast.ts'
import { column, dialog, openBoard, openRecord, openTable, rows, type Stage } from './helpers.ts'

const LISTS = ['/', '/organizations', '/contacts', '/deals', '/pipeline'] as const

async function check(page: Page, path: string, name: string): Promise<void> {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto(path)
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(sideways, `${path} at ${width} doesn't scroll sideways`).toBeLessThanOrEqual(0)
    expect(await faintText(page), 'text that is hard to read').toEqual([])
    await page.screenshot({
      path: join(root, 'test-results/screens', `${name}-${width}.png`),
      fullPage: path !== '/pipeline',
    })
  }
}

const nameOf = (path: string) => (path === '/' ? 'dashboard' : path.slice(1).replace('/', '-'))

test.describe('with the sample records', () => {
  for (const path of [...LISTS, '/organizations/1', '/contacts/1', '/deals/1']) {
    test(path, ({ page }) => check(page, path, nameOf(path)))
  }

  test('the text in a form is easy to read, mistakes included', async ({ page }) => {
    await page.goto('/deals')
    await page.getByRole('button', { name: 'Add deal' }).click()
    await dialog(page).getByRole('textbox', { name: 'Value' }).fill('12.50')
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toContainText('Use whole dollars, without cents.')
    await page.waitForTimeout(300)
    expect(await faintText(page)).toEqual([])
  })

  test('each stage and status has its color from the spec on every screen', async ({ page }) => {
    const [ink, white] = ['rgb(7, 59, 76)', 'rgb(255, 255, 255)']
    // The exact color, then the label's background and text
    const colors: Record<Stage, [string, string, string]> = {
      New: ['rgb(6, 214, 160)', 'rgb(6, 214, 160)', ink],
      Qualified: ['rgb(255, 193, 69)', 'rgb(255, 193, 69)', ink],
      Proposal: ['rgb(247, 140, 107)', 'rgb(247, 140, 107)', ink],
      Negotiation: ['rgb(17, 138, 178)', 'rgb(14, 116, 151)', white],
      Won: [ink, ink, white],
      Lost: ['rgb(205, 216, 219)', 'rgb(205, 216, 219)', ink],
    }
    const label = (place: number, name: string) =>
      rows(page).locator(`td:nth-child(${place}) span`).getByText(name, { exact: true }).first()
    const checkLabel = async (place: number, name: string, [, background, text]: [string, string, string]) => {
      await expect(label(place, name), name).toHaveCSS('background-color', background)
      await expect(label(place, name), name).toHaveCSS('color', text)
    }
    const stages = Object.keys(colors) as Stage[]

    await openTable(page, 'Deals')
    for (const stage of stages) await checkLabel(4, stage, colors[stage])
    await openTable(page, 'Contacts')
    await checkLabel(2, 'Lead', colors.New)
    await checkLabel(2, 'Qualified', colors.Qualified)
    await checkLabel(2, 'Customer', colors.Won)
    await openBoard(page)
    for (const stage of stages)
      await expect(column(page, stage).locator('header i'), stage).toHaveCSS('background-color', colors[stage][0])
    await openRecord(page, 'Deals', 'Annual renewal')
    for (const stage of stages) {
      const button = page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: stage })
      await expect(button.locator('span'), stage).toHaveCSS('background-color', colors[stage][0])
    }
  })

  test('the three brand fonts are used', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Instrument Serif/)
    await page.waitForLoadState('networkidle')
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [
        ...new Set(
          [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', '')),
        ),
      ]
    })
    expect(loaded.sort()).toEqual(['Instrument Sans Variable', 'Instrument Serif', 'JetBrains Mono Variable'])
  })
})

test.describe('with no records', () => {
  test.use({ records: 'empty' })
  for (const path of LISTS) {
    test(path, ({ page }) => check(page, path, `empty-${nameOf(path)}`))
  }
})
