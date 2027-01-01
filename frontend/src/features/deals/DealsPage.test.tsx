import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { aDeal, fakeBackend, showApp } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const DEALS = [
  aDeal({ id: 1, name: 'Alpha', stage: 'Won', value: 300, probability: 100, close_date: '2026-10-01' }),
  aDeal({
    id: 2,
    name: 'Bravo',
    stage: 'New',
    value: null,
    probability: 10,
    close_date: null,
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
  }),
  aDeal({
    id: 3,
    name: 'Charlie',
    stage: 'Proposal',
    value: 100,
    probability: 50,
    close_date: '2026-09-30',
    late: true,
    organization_name: 'Wren & Co',
    main_contact_name: 'Alice Wren',
  }),
]

async function openDeals(deals: Deal[] = DEALS) {
  fakeBackend({ 'GET /deals': deals, 'GET /contacts': [], 'GET /organizations': [] })
  const app = showApp('/deals')
  if (deals.length > 0) await screen.findByRole('table')
  return app
}

const rows = () => screen.getAllByRole('row').slice(1)
const names = () => rows().map((row) => within(row).getByRole('link').textContent)
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .slice(0, -1)
    .map((cell) => cell.textContent)

const sortBy = (user: UserEvent, heading: string) => user.click(screen.getByRole('button', { name: heading }))

describe('the Deals table', () => {
  it('shows each deal in its columns, leaving blanks empty and marking late ones', async () => {
    await openDeals()
    expect(screen.getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
      'Name',
      'Organization',
      'Main contact',
      'Stage',
      'Value',
      'Probability',
      'Close date',
      'Edit or delete',
    ])
    expect(rows().map(cells)).toEqual([
      ['Alpha', 'Harbor Foods', 'Maria Lopez', 'Won', '$300', '100%', 'Oct 1, 2026'],
      ['Bravo', '', '', 'New', '', '10%', ''],
      ['Charlie', 'Wren & Co', 'Alice Wren', 'Proposal', '$100', '50%', 'LateSep 30, 2026'],
    ])
  })

  it('sorts stages in pipeline order', async () => {
    const { user } = await openDeals()
    await sortBy(user, 'Stage')
    expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha'])
  })

  it.each([
    ['Organization', ['Alpha', 'Charlie', 'Bravo'], ['Charlie', 'Alpha', 'Bravo']],
    ['Main contact', ['Charlie', 'Alpha', 'Bravo'], ['Alpha', 'Charlie', 'Bravo']],
    ['Value', ['Charlie', 'Alpha', 'Bravo'], ['Alpha', 'Charlie', 'Bravo']],
    ['Probability', ['Bravo', 'Charlie', 'Alpha'], ['Alpha', 'Charlie', 'Bravo']],
    ['Close date', ['Charlie', 'Alpha', 'Bravo'], ['Alpha', 'Charlie', 'Bravo']],
  ])('sorts by %s both ways, with blanks last', async (heading, ascending, descending) => {
    const { user } = await openDeals()
    await sortBy(user, heading)
    expect(names()).toEqual(ascending)
    await sortBy(user, heading)
    expect(names()).toEqual(descending)
  })

  it.each([
    ['name', 'brav', 'Bravo'],
    ['organization', 'wren &', 'Charlie'],
    ['main contact', 'alice', 'Charlie'],
    ['stage', 'won', 'Alpha'],
  ])('searches the %s', async (_, typed, found) => {
    const { user } = await openDeals()
    await user.type(screen.getByRole('searchbox', { name: 'Search deals' }), typed)
    expect(names()).toEqual([found])
  })

  it('opens an empty form to add a deal', async () => {
    const { user } = await openDeals()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue('')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it("opens a row's deal in the form to edit it", async () => {
    const { user } = await openDeals()
    await user.click(screen.getByRole('button', { name: 'Edit Charlie' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByRole('textbox', { name: /^Name/ })).toHaveValue('Charlie')
  })

  it('says what will appear when there are no deals, and offers to add one', async () => {
    const { user } = await openDeals([])
    expect(await screen.findByRole('heading', { name: 'No deals yet' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeInTheDocument()
  })
})
