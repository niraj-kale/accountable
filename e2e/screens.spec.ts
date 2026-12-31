/** Saves a picture of every screen in test-results/screens, and checks what can be checked without eyes. */
import type { Page } from '@playwright/test'
import { join } from 'node:path'
import { expect, root, test } from './app.ts'
import { faintText } from './contrast.ts'
import { dialog } from './helpers.ts'

const LISTS = ['/', '/organizations', '/contacts', '/deals', '/pipeline'] as const

async function check(page: Page, path: string, name: string): Promise<void> {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto(path)
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sideways, `${path} at ${width} doesn't scroll sideways`).toBeLessThanOrEqual(0)
    expect(await faintText(page), 'text that is hard to read').toEqual([])
    await page.screenshot({ path: join(root, 'test-results/screens', `${name}-${width}.png`), fullPage: path !== '/pipeline' })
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

  test('the three brand fonts are used', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Instrument Serif/)
    await page.waitForLoadState('networkidle')
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [...new Set([...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', '')))]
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
