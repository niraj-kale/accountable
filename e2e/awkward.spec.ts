import { expect, test } from './app.ts'
import {
  card,
  choose,
  dialog,
  doubleClick,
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

const NAMES = [
  `O'Brien "the" & <b>Bold</b> Ltd`,
  'Zoë Müller 🚀 Ångström',
  `${'Very long name '.repeat(13)}end!!`.slice(0, 200),
]

for (const name of NAMES) {
  test(`"${name.slice(0, 30)}" shows correctly everywhere`, async ({ page }) => {
    await page.goto('/pipeline')
    await page.locator('main header').getByRole('button', { name: 'Add deal', exact: true }).click()
    await dialog(page).getByRole('textbox', { name: 'Name' }).fill(name)
    await choose(page, 'Main contact', name, `Add "${name}"`)
    await dialog(page).getByRole('button', { name: 'Add deal' }).click()
    await expect(message(page)).toContainText(`${name} added.`)
    await expect(card(page, 'New', name)).toBeVisible()
    const shown = (await card(page, 'New', name).boundingBox())!
    expect(Math.round(shown.height)).toBe(80)

    await openTable(page, 'Deals')
    await search(page).fill(name)
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).getByRole('link')).toHaveText(name)
    await rows(page).getByRole('link').click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
    await page.getByRole('main').getByRole('textbox', { name: 'What happened' }).fill(name)
    await page.getByRole('button', { name: 'Tomorrow' }).click()
    await page.getByRole('button', { name: 'Log call' }).click()
    await expect(panel(page, 'Timeline').getByRole('listitem').first()).toContainText(name)

    await page.goto('/')
    await expect(panel(page, 'Follow-ups').getByRole('link', { name })).toBeVisible()
    await expect(panel(page, 'Recent activity')).toContainText(name)
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(sideways).toBeLessThanOrEqual(0)
  })
}

test('two contacts with the same name can be told apart when choosing one', async ({ page }) => {
  await openTable(page, 'Contacts')
  for (const organization of ['Harbor Foods', 'Wren & Co']) {
    await page.getByRole('button', { name: 'Add contact' }).click()
    await page.keyboard.type('Sam Jones')
    await choose(page, 'Organization', organization, organization)
    await dialog(page).getByRole('button', { name: 'Add contact' }).click()
    await expect(dialog(page)).toHaveCount(0)
  }
  await openTable(page, 'Deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.keyboard.type('Same names')
  await dialog(page).getByRole('combobox', { name: 'Main contact' }).fill('sam jones')
  await expect(page.getByRole('option', { name: 'Sam Jones' })).toHaveCount(3)
  await page.getByRole('option', { name: /Sam Jones.*Wren & Co/ }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Organization' })).toHaveValue('Wren & Co')
  await dialog(page).getByRole('button', { name: 'Add deal' }).click()
  await search(page).fill('same names')
  await expect(rows(page)).toContainText(['Wren & Co'])
})

test('a double click on Save adds one record', async ({ page }) => {
  await openTable(page, 'Organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  await page.keyboard.type('Once Only Ltd')
  // Once the form has finished rising into place
  await page.waitForTimeout(250)
  await doubleClick(page, dialog(page).getByRole('button', { name: 'Add organization' }))
  await expect(dialog(page)).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Once Only Ltd')).toHaveCount(1)
})

for (const [section, kind] of [
  ['Organizations', 'organization'],
  ['Contacts', 'contact'],
  ['Deals', 'deal'],
] as const) {
  test(`a double click that closes a form never opens a record under it: ${section}`, async ({ page }) => {
    await openTable(page, section)
    const add = page.getByRole('main').getByRole('button', { name: `Add ${kind}` })
    for (const name of ['Cancel', `Add ${kind}`]) {
      await add.click()
      if (name !== 'Cancel') await page.keyboard.type('Once Only')
      // Once the form has finished rising into place
      await page.waitForTimeout(250)
      await doubleClick(page, dialog(page).getByRole('button', { name }))
      await expect(dialog(page)).toHaveCount(0)
      await expect(page).toHaveURL(`/${section.toLowerCase()}`)
    }
    await search(page).fill('once only')
    await expect(rows(page)).toHaveCount(1)
  })
}

test('a double click on Log call logs one call, without an error', async ({ page }) => {
  await openRecord(page, 'Contacts', 'Maria Lopez')
  const entries = panel(page, 'Timeline').getByRole('listitem')
  await expect(entries.first()).toBeVisible()
  const before = await entries.count()
  await page.getByRole('main').getByRole('textbox', { name: 'What happened' }).fill('Once only')
  await doubleClick(page, page.getByRole('button', { name: 'Log call' }))
  await expect(message(page)).toContainText('Call logged.')
  await expect(entries).toHaveCount(before + 1)
  await expect(page.getByText('Say what happened.')).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
})

for (const clicks of [2, 5]) {
  test(`${clicks} quick clicks on a button save once when the first only closes a calendar`, async ({ page }) => {
    await openTable(page, 'Deals')
    await page.getByRole('main').getByRole('button', { name: 'Add deal' }).click()
    await page.keyboard.type('Calendar open')
    await page.waitForTimeout(250)
    await dialog(page).getByRole('button', { name: 'Choose close date' }).click()
    await expect(page.getByRole('grid')).toBeVisible()
    // The form is hidden from everything but the eye while its calendar is open
    await doubleClick(page, page.locator('form button[type=submit]'), 200, clicks)
    await expect(message(page)).toContainText('Calendar open added.')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL('/deals')
    await search(page).fill('calendar open')
    await expect(rows(page)).toHaveCount(1)

    await openRecord(page, 'Contacts', 'Maria Lopez')
    const entries = panel(page, 'Timeline').getByRole('listitem')
    await expect(entries.first()).toBeVisible()
    const before = await entries.count()
    await page.getByRole('main').getByRole('textbox', { name: 'What happened' }).fill('Calendar open')
    await page.getByRole('button', { name: 'Choose follow-up date' }).click()
    await expect(page.getByRole('grid')).toBeVisible()
    await doubleClick(page, page.locator('form button[type=submit]'), 200, clicks)
    await expect(message(page)).toContainText('Call logged.')
    await expect(entries).toHaveCount(before + 1)
    await expect(page.getByText('Say what happened.')).toHaveCount(0)
  })
}

test('a half-typed date is never lost without asking', async ({ page }) => {
  await openTable(page, 'Contacts')
  await page.getByRole('link', { name: 'Deals', exact: true }).first().click()
  await expect(page).toHaveURL('/deals')
  await page.getByRole('main').getByRole('button', { name: 'Add deal' }).click()
  await typeDate(page, 'Close date', '11/22')
  const leave = [
    () => dialog(page).getByRole('button', { name: 'Cancel' }).click(),
    () => page.keyboard.press('Escape'),
    () => page.goBack(),
  ]
  for (const way of leave) {
    await way()
    await question(page).getByRole('button', { name: 'Keep editing' }).click()
    await expect(question(page)).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Close date' })).toHaveText(/11\W*22\W*yyyy/)
  }
  await page.goBack()
  await question(page).getByRole('button', { name: 'Leave without saving' }).click()
  await expect(page).toHaveURL('/contacts')
})

test('a date has a button to clear it as soon as any of it is typed', async ({ page }) => {
  await openTable(page, 'Deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.keyboard.type('Half a date')
  const clear = dialog(page).getByRole('button', { name: 'Clear close date' })
  await expect(clear).toBeHidden()
  await typeDate(page, 'Close date', '12')
  await expect(clear).toBeVisible()
  await clear.click()
  await expect(clear).toBeHidden()
  await page.keyboard.type('12312026')
  await expect(clear).toBeVisible()
  await page.keyboard.press('Enter')
  await search(page).fill('half a date')
  await expect(rows(page)).toContainText(['Dec 31, 2026'])
})

test('a date with a part deleted is never saved as a different date', async ({ page }) => {
  await openRecord(page, 'Deals', 'Annual renewal')
  await expect(panel(page, 'Details')).toContainText('Oct 23, 2026')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const date = dialog(page).getByRole('group', { name: 'Close date' })
  await date.getByRole('spinbutton', { name: 'day' }).click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toContainText('Finish the date, or clear it.')
  await dialog(page).getByRole('button', { name: 'Save deal' }).click()
  await expect(dialog(page)).toContainText('Finish the date, or clear it.')

  await date.getByRole('spinbutton', { name: 'day' }).click()
  await page.keyboard.type('24')
  await expect(dialog(page)).not.toContainText('Finish the date, or clear it.')
  await page.keyboard.press('Enter')
  await expect(panel(page, 'Details')).toContainText('Oct 24, 2026')
})
