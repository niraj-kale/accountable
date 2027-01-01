/** Every test here uses only the keyboard. */
import type { Page } from '@playwright/test'
import { expect, test } from './app.ts'
import { card, cards, dialog, message, openRecord, openTable, panel, question, row } from './helpers.ts'

/** The name of whatever has the keyboard, after checking that this can be seen. */
async function focused(page: Page): Promise<string> {
  const found = await page.evaluate(() => {
    const element = document.activeElement as HTMLElement
    if (element === document.body) return { name: '', visible: true }
    const outlined = (e: Element | null) => {
      if (!e) return false
      const { outlineStyle, outlineWidth } = getComputedStyle(e)
      return outlineStyle !== 'none' && Number.parseFloat(outlineWidth) >= 1
    }
    const box = element.closest('[role=group]')
    // Parts of a date are filled in instead of outlined
    const filled = element.getAttribute('role') === 'spinbutton' && outlined(box)
    const labels = (element.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
    const name =
      element.getAttribute('aria-label') ??
      (labels.join('') || null) ??
      (element as HTMLInputElement).labels?.[0]?.textContent ??
      element.textContent ??
      ''
    return {
      name: name.trim(),
      visible: outlined(element) || outlined(element.closest('label')) || filled || element.id === 'content',
    }
  })
  expect(found.visible, `"${found.name}" shows that it has the keyboard`).toBe(true)
  return found.name
}

async function tabTo(page: Page, name: string | RegExp, most = 90): Promise<void> {
  for (let presses = 0; presses < most; presses++) {
    const at = await focused(page)
    if (typeof name === 'string' ? at === name : name.test(at)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Never reached ${name}`)
}

test('add a contact', async ({ page }) => {
  await openTable(page, 'Contacts')
  await tabTo(page, 'Add contact')
  await page.keyboard.press('Enter')
  await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.keyboard.type('Nadia Quill')
  await tabTo(page, /^Organization/)
  await page.keyboard.type('harbor')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await tabTo(page, /^Job title/)
  await page.keyboard.type('Buyer')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Nadia Quill')).toContainText('Harbor Foods')
  await expect.poll(() => focused(page)).toBe('Add contact')
})

test('a key pressed twice closes a form without opening it again', async ({ page }) => {
  await openTable(page, 'Contacts')
  const pressTwice = async (key: string) => {
    await page.keyboard.press(key)
    await page.waitForTimeout(150)
    await page.keyboard.press(key)
    await page.waitForTimeout(300)
  }
  await tabTo(page, 'Add contact')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Nadia Quill')
  await pressTwice('Enter')
  await expect(row(page, 'Nadia Quill')).toHaveCount(1)
  await expect(dialog(page)).toHaveCount(0)

  await page.waitForTimeout(500)
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await tabTo(page, 'Cancel')
  await pressTwice('Space')
  await expect(dialog(page)).toHaveCount(0)
})

test('move a card into Won and undo it', async ({ page }) => {
  await page.goto('/pipeline')
  await expect(card(page, 'Negotiation', 'Fleet tracking')).toBeVisible()
  await tabTo(page, /Fleet tracking/)
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  await page.keyboard.press('Space')
  await expect(message(page)).toContainText('Fleet tracking won.')
  await expect(card(page, 'Won', 'Fleet tracking')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(card(page, 'Negotiation', 'Fleet tracking')).toBeVisible()
  await expect(cards(page, 'Won').filter({ hasText: 'Fleet tracking' })).toHaveCount(0)
})

test('open a deal from its card', async ({ page }) => {
  await page.goto('/pipeline')
  await expect(card(page, 'Negotiation', 'Fleet tracking')).toBeVisible()
  await tabTo(page, /Fleet tracking/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fleet tracking')
})

test('log a call with a follow-up', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  await tabTo(page, /^What happened/)
  await page.keyboard.type('Agreed the new price')
  await tabTo(page, 'Tomorrow')
  await page.keyboard.press('Space')
  await tabTo(page, /^Next step/)
  await page.keyboard.type('Send the contract')
  await page.keyboard.press('Enter')
  const first = panel(page, 'Timeline').getByRole('listitem').first()
  await expect(first).toContainText('Agreed the new price')
  await expect(first).toContainText('Send the contract')
  await tabTo(page, /^Follow up.*Send the contract/)
  await page.keyboard.press('Space')
  await expect(first.getByRole('checkbox')).toBeChecked()
})

test('sort a table, open a deal and delete it', async ({ page }) => {
  await openTable(page, 'Deals')
  await tabTo(page, 'Value')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('columnheader', { name: 'Value' })).toHaveAttribute('aria-sort', 'ascending')
  await tabTo(page, 'Support contract', 200)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Support contract')
  await tabTo(page, 'Delete')
  await page.keyboard.press('Enter')
  await expect(question(page)).toBeVisible()
  await tabTo(page, 'Delete deal')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/deals')
  await expect(message(page)).toContainText('Support contract deleted.')
})

test('the keyboard stays inside an open form, and goes back to where it was', async ({ page }) => {
  await openTable(page, 'Deals')
  await tabTo(page, 'Edit Annual renewal')
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  for (let presses = 0; presses < 25; presses++) {
    await page.keyboard.press('Tab')
    await focused(page)
    expect(await page.evaluate(() => document.activeElement!.closest('[role=dialog]') !== null)).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => focused(page)).toBe('Edit Annual renewal')
})

test('people who ask for less movement get none', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openTable(page, 'Contacts')
  await page.getByRole('button', { name: 'Add contact' }).press('Enter')
  const longest = await page.evaluate(() =>
    Math.max(...document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().duration ?? 0)), 0),
  )
  expect(longest).toBeLessThanOrEqual(1)
})
