/** The columns of each table, and what its search looks in, as listed in the spec under TAB-1. */
import { expect, test } from './app.ts'
import { cells, heading, openTable, row, rows, search } from './helpers.ts'

const TABLES = [
  {
    section: 'Organizations',
    columns: ['Name', 'Industry', 'Website', 'Contacts', 'Deals', 'Open pipeline'],
    searched: ['Name', 'Industry', 'Website'],
  },
  {
    section: 'Contacts',
    columns: ['Name', 'Status', 'Organization', 'Job title', 'Email', 'Phone', 'Last activity'],
    searched: ['Name', 'Organization', 'Job title', 'Email', 'Phone'],
  },
  {
    section: 'Deals',
    columns: ['Name', 'Organization', 'Main contact', 'Stage', 'Value', 'Probability', 'Close date'],
    searched: ['Name', 'Organization', 'Main contact', 'Stage'],
  },
] as const

const ORDERS: Record<string, string[]> = {
  Status: ['Lead', 'Qualified', 'Customer'],
  Stage: ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'],
}
const NUMBERS = ['Contacts', 'Deals', 'Open pipeline', 'Value', 'Probability']
const DATES = ['Last activity', 'Close date']
const alphabet = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Compares two cells of a column the way a person would. */
function compare(column: string, a: string, b: string): number {
  if (ORDERS[column]) return ORDERS[column].indexOf(a) - ORDERS[column].indexOf(b)
  if (NUMBERS.includes(column)) return Number(a.replace(/[$,%]/g, '')) - Number(b.replace(/[$,%]/g, ''))
  if (DATES.includes(column)) return Date.parse(a.replace('Late', '')) - Date.parse(b.replace('Late', ''))
  return alphabet.compare(a, b)
}

for (const { section, columns, searched } of TABLES) {
  test(`${section} has the right columns, and every one of them sorts`, async ({ page }) => {
    await openTable(page, section)
    await expect(page.getByRole('columnheader')).toHaveText([...columns, 'Edit or delete'])
    // Name goes last, because the table starts sorted by it.
    for (const column of [...columns.slice(1), 'Name']) {
      await heading(page, column).getByRole('button').click()
      await expect(heading(page, column)).toHaveAttribute('aria-sort', 'ascending')
      const shown = (await cells(page, columns.indexOf(column as never) + 1)).filter(Boolean)
      expect(new Set(shown).size, `${column} has more than one value to sort`).toBeGreaterThan(1)
      expect(shown, `sorted by ${column}`).toEqual([...shown].sort((a, b) => compare(column, a, b)))
    }
  })

  test(`${section} can be searched by ${searched.join(', ').toLowerCase()}`, async ({ page }) => {
    await openTable(page, section)
    const total = await rows(page).count()
    for (const column of searched) {
      await search(page).fill('')
      await expect(rows(page)).toHaveCount(total)
      const values = await cells(page, columns.indexOf(column as never) + 1)
      const place = values.findIndex(Boolean)
      const name = (await cells(page, 1))[place]!
      await search(page).fill(values[place]!)
      await expect(
        row(page, name).filter({ hasText: values[place]! }).first(),
        `${column}: ${values[place]}`,
      ).toBeVisible()
      expect(await rows(page).count(), `${column} narrows the table`).toBeLessThan(total)
    }
  })
}
