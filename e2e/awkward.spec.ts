import { expect, test } from './app.ts'
import { card, choose, dialog, message, openTable, panel, row, rows, search } from './helpers.ts'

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
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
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
  await dialog(page).getByRole('button', { name: 'Add organization' }).dblclick()
  await expect(dialog(page)).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Once Only Ltd')).toHaveCount(1)
})
