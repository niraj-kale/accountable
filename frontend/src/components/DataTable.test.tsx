import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { DataTable, useTableState, type Column } from './DataTable'

interface Row {
  id: number
  name: string
  stage: string
  value: number | null
  status: string
}

const STAGES = ['New', 'Proposal', 'Won', 'Lost']
const columns: Column<Row>[] = [
  { id: 'name', name: 'Name', value: (row) => row.name },
  { id: 'stage', name: 'Stage', value: (row) => STAGES.indexOf(row.stage), show: (row) => row.stage },
  { id: 'value', name: 'Value', value: (row) => row.value, number: true },
]
const row = (id: number, name: string, stage: string, value: number | null, status = 'Lead'): Row => ({
  id,
  name,
  stage,
  value,
  status,
})
const few = [
  row(1, 'éclair', 'Won', 300, 'Customer'),
  row(2, 'Banana', 'New', null),
  row(3, 'apple 10', 'Lost', 100),
  row(4, 'Apple 9', 'Proposal', 200, 'Qualified'),
]
const many = Array.from({ length: 120 }, (_, i) => row(i + 1, `Deal ${i + 1}`, 'New', i))

const onEdit = vi.fn()
const onDelete = vi.fn()
beforeEach(() => vi.clearAllMocks())

function Table({ rows, filtered }: { rows: Row[]; filtered: boolean }) {
  const state = useTableState()
  return (
    <DataTable
      label="Deals"
      rows={rows}
      columns={columns}
      searchIn={(r) => [r.name, r.stage]}
      state={state}
      filter={
        filtered ? { name: 'Status', options: ['Lead', 'Qualified', 'Customer'], of: (r) => r.status } : undefined
      }
      pathOf={(r) => `/deals/${r.id}`}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  )
}

function show(rows: Row[], address = '/deals', filtered = false) {
  const router = createMemoryRouter(
    [
      { path: '/deals', element: <Table rows={rows} filtered={filtered} /> },
      { path: '/deals/:id', element: <p>One deal</p> },
    ],
    { initialEntries: [address] },
  )
  render(<RouterProvider router={router} />)
  return {
    user: userEvent.setup(),
    router,
    address: () => router.state.location.pathname + router.state.location.search,
  }
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]!.textContent)
const heading = (name: string) => screen.getByRole('columnheader', { name: new RegExp(`^${name}`) })

it('starts sorted by name, ignoring case and accents, with numbers in order', () => {
  show(few)
  expect(names()).toEqual(['Apple 9', 'apple 10', 'Banana', 'éclair'])
  expect(heading('Name')).toHaveAttribute('aria-sort', 'ascending')
})

it('sorts each way when a heading is clicked', async () => {
  const { user } = show(few)
  await user.click(within(heading('Name')).getByRole('button'))
  expect(names()).toEqual(['éclair', 'Banana', 'apple 10', 'Apple 9'])
  expect(heading('Name')).toHaveAttribute('aria-sort', 'descending')
})

it('keeps blank cells last both ways', async () => {
  const { user } = show(few)
  const sort = within(heading('Value')).getByRole('button')
  await user.click(sort)
  expect(names()).toEqual(['apple 10', 'Apple 9', 'éclair', 'Banana'])
  await user.click(sort)
  expect(names()).toEqual(['éclair', 'Apple 9', 'apple 10', 'Banana'])
})

it('sorts stages in pipeline order', async () => {
  const { user } = show(few)
  await user.click(within(heading('Stage')).getByRole('button'))
  expect(names()).toEqual(['Banana', 'Apple 9', 'éclair', 'apple 10'])
})

it('filters as you type, and says when nothing is found', async () => {
  const { user } = show(few)
  const box = screen.getByRole('searchbox', { name: 'Search deals' })
  await user.type(box, 'ECLAIR won')
  expect(names()).toEqual(['éclair'])
  await user.type(box, 'x')
  expect(screen.getByText('No deals match "ECLAIR wonx".')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show all deals' }))
  expect(names()).toHaveLength(4)
  expect(box).toHaveValue('')
})

it('shows 50 rows to a page', async () => {
  const { user, address } = show(many)
  expect(names()).toHaveLength(50)
  expect(screen.getByText('1 to 50 of 120')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  expect(names()).toHaveLength(20)
  expect(screen.getByText('101 to 120 of 120')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  expect(address()).toBe('/deals?page=3')
  await user.type(screen.getByRole('searchbox'), 'deal 1')
  expect(screen.getByText('1 to 40 of 40')).toBeInTheDocument()
})

it('has no page buttons when everything fits', () => {
  show(few)
  expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument()
})

it('keeps its state in the address', async () => {
  const { user, address } = show(many, '/deals', true)
  await user.click(within(heading('Value')).getByRole('button'))
  await user.click(within(heading('Value')).getByRole('button'))
  await user.click(screen.getByRole('radio', { name: /^Lead/ }))
  await user.type(screen.getByRole('searchbox'), 'deal')
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  expect(address()).toBe('/deals?q=deal&show=Lead&sort=-value&page=2')
})

it('starts from the state in the address', () => {
  show(many, '/deals?q=deal&sort=-value&page=2')
  expect(screen.getByRole('searchbox')).toHaveValue('deal')
  expect(names()[0]).toBe('Deal 70')
  expect(heading('Value')).toHaveAttribute('aria-sort', 'descending')
})

it.each(['/deals?page=99', '/deals?page=abc', '/deals?sort=nothing', '/deals?show=Friend'])(
  'copes with an address that makes no sense: %s',
  (address) => {
    show(many, address, true)
    expect(names().length).toBeGreaterThan(0)
  },
)

it('starts again when its own address is opened without any state', async () => {
  const { user, router } = show(few)
  await user.type(screen.getByRole('searchbox'), 'banana')
  expect(names()).toHaveLength(1)
  await router.navigate('/deals')
  expect(await screen.findByText('Apple 9')).toBeInTheDocument()
  expect(screen.getByRole('searchbox')).toHaveValue('')
})

it('filters by status, with a count beside each', async () => {
  const { user } = show(few, '/deals', true)
  const options = screen.getAllByRole('radio').map((radio) => radio.closest('label')!.textContent)
  expect(options).toEqual(['All4', 'Lead2', 'Qualified1', 'Customer1'])
  await user.click(screen.getByRole('radio', { name: /^Customer/ }))
  expect(names()).toEqual(['éclair'])
  await user.click(screen.getByRole('radio', { name: /^All/ }))
  expect(names()).toHaveLength(4)
})

it('opens a record when its row is clicked', async () => {
  const { user, address } = show(few)
  await user.click(screen.getByText('Proposal'))
  expect(address()).toBe('/deals/4')
})

it('edits and deletes without opening the record', async () => {
  const { user, address } = show(few)
  await user.click(screen.getByRole('button', { name: 'Edit Banana' }))
  await user.click(screen.getByRole('button', { name: 'Delete Banana' }))
  expect(onEdit).toHaveBeenCalledWith(few[1])
  expect(onDelete).toHaveBeenCalledWith(few[1])
  expect(address()).toBe('/deals')
})
