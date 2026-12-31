import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { type App, expect, test } from './app.ts'
import { dialog, openTable, row, rows, search } from './helpers.ts'

/** The copy a command says it saved. */
function copyIn(output: string, app: App): string {
  const path = output.match(/\S+accountable-\d{4}-\d{2}-\d{2}-\d{6}\S*\.db/)?.[0]
  expect(path, output).toBeTruthy()
  expect(existsSync(path!)).toBe(true)
  expect(path!.startsWith(realpathSync(app.copies))).toBe(true)
  return path!
}

test('clear and seed work while the app is open, and each saves a copy first', async ({ page, app }) => {
  await openTable(page, 'Contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.keyboard.type('Somebody Mine')
  await page.keyboard.press('Enter')
  await search(page).fill('somebody mine')
  await expect(row(page, 'Somebody Mine')).toBeVisible()
  await search(page).fill('')

  const mine = copyIn(await app.command('clear'), app)
  const copy = new DatabaseSync(mine, { readOnly: true })
  expect(copy.prepare('select count(*) as n from contacts').get()).toEqual({ n: 61 })
  copy.close()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'No contacts yet' })).toBeVisible()
  await app.restart()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'No contacts yet' })).toBeVisible()
  await page.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')

  const empty = copyIn(await app.command('seed'), app)
  expect(empty).not.toBe(mine)
  await page.reload()
  await expect(rows(page)).toHaveCount(50)
  await expect(page.getByRole('status')).toHaveText('1 to 50 of 60')
  await app.restart()
  await page.reload()
  await expect(page.getByRole('status')).toHaveText('1 to 50 of 60')
  expect(readdirSync(app.copies).length).toBeGreaterThanOrEqual(2)
})

test('the records are replaced for the next test even if the app is still reading the old ones', async ({ app }) => {
  await app.reset('empty')
  await app.reset('sample')
  const reader = new DatabaseSync(app.database, { readOnly: true })
  const count = () => reader.prepare('SELECT count(*) AS total FROM organizations').get()?.total
  try {
    reader.exec('BEGIN')
    expect(count()).toBe(25)
    const reset = app.reset('empty')
    await Promise.all([reset, new Promise((next) => setTimeout(next, 200)).then(() => reader.exec('COMMIT'))])
    expect(count()).toBe(0)
  } finally {
    reader.close()
  }
})
