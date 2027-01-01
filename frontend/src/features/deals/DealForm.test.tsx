import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Deal } from '../../api/types'
import { MetaProvider } from '../../components/Shell'
import { DealForm } from './DealForm'

const META = {
  today: '2026-10-15',
  stages: [
    { name: 'New' as const, probability: 10, open: true },
    { name: 'Qualified' as const, probability: 25, open: true },
    { name: 'Proposal' as const, probability: 50, open: true },
    { name: 'Won' as const, probability: 100, open: false },
    { name: 'Lost' as const, probability: 0, open: false },
  ],
}
const ORGANIZATIONS = [
  { id: 1, name: 'Harbor Foods', industry: 'Food and drink', website: null },
  { id: 2, name: 'Wren & Co', industry: null, website: null },
]
const CONTACTS = [
  { id: 5, name: 'Maria Lopez', organization_id: 1, organization_name: 'Harbor Foods', job_title: 'Buyer' },
  { id: 6, name: 'Alice Wren', organization_id: 2, organization_name: 'Wren & Co', job_title: null },
]
const DEAL: Deal = {
  id: 9,
  name: 'Renewal',
  organization_id: 1,
  organization_name: 'Harbor Foods',
  main_contact_id: null,
  main_contact_name: null,
  stage: 'Proposal',
  value: 48000,
  probability: 65,
  close_date: '2026-12-01',
  position: 0,
  late: false,
  added_by: null,
  changed_by: null,
}

let sent: { method: string; url: string; body: Record<string, unknown> }[]

beforeEach(() => {
  sent = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
      if (url === '/api/organizations') return json(ORGANIZATIONS)
      if (url === '/api/contacts') return json(CONTACTS)
      sent.push({ method: options.method!, url, body: JSON.parse(String(options.body)) })
      return json({ deal: DEAL, stage_change_id: null, new_customer: null })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

async function show(props: Partial<Parameters<typeof DealForm>[0]> = {}) {
  const form = (
    <QueryClientProvider client={new QueryClient()}>
      <MetaProvider value={META}>
        <DealForm onClose={() => {}} {...props} />
      </MetaProvider>
    </QueryClientProvider>
  )
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: form }])} />)
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveFocus())
  return userEvent.setup()
}

const stage = () => screen.getByRole('combobox', { name: /^Stage/ })
const probability = () => screen.getByRole('textbox', { name: /^Probability/ })
const organization = () => screen.getByRole('combobox', { name: /^Organization/ })
const contact = () => screen.getByRole('combobox', { name: /^Main contact/ })
const closeDate = () =>
  within(screen.getByRole('group', { name: /^Close date/ }))
    .getAllByRole('spinbutton')
    .map((s) => s.textContent)
    .join('/')

it('starts a new deal at the first stage, with its usual probability', async () => {
  await show()
  expect(stage()).toHaveValue('New')
  expect(probability()).toHaveValue('10')
  expect(closeDate()).toBe('mm/dd/yyyy')
})

it('starts at the stage it was opened for', async () => {
  await show({ start: { stage: 'Won' } })
  expect(probability()).toHaveValue('100')
  expect(closeDate()).toBe('10/15/2026')
})

it('choosing a stage fills in the probability, which can then be changed', async () => {
  const user = await show()
  await user.selectOptions(stage(), 'Qualified')
  expect(probability()).toHaveValue('25')
  await user.clear(probability())
  await user.type(probability(), '40')
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ name: 'New work', stage: 'Qualified', probability: 40, close_date: null })
})

it('choosing Won fills in today and 100%, and choosing an open stage again puts the date back', async () => {
  const user = await show({ deal: DEAL })
  await user.selectOptions(stage(), 'Won')
  expect(closeDate()).toBe('10/15/2026')
  expect(probability()).toHaveValue('100')
  expect(probability()).toHaveAttribute('readonly')
  await user.selectOptions(stage(), 'Qualified')
  expect(closeDate()).toBe('12/1/2026')
  expect(probability()).toHaveValue('25')
})

/** Opens a deal, chooses each stage in turn, then saves it under a new name. Returns what was sent. */
async function saveAfter(deal: Partial<Deal>, stages: string[]) {
  const user = await show({ deal: { ...DEAL, ...deal } })
  for (const name of stages) await user.selectOptions(stage(), name)
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), ' 2027{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  return sent[0]!.body
}

const WON = { stage: 'Won', probability: 100, close_date: '2026-06-10' } as const

it.each([
  ['a won deal keeps the day it was won', WON, ['Lost', 'Won']],
  ['a won deal keeps it after an open stage too', WON, ['New', 'Won']],
  ['an open deal without a date still has none', { close_date: null }, ['Won', 'Proposal']],
  ['a probability set by hand is kept', {}, ['Qualified', 'Proposal']],
  ['a probability set by hand is kept after Won', {}, ['Won', 'Qualified', 'Lost', 'Proposal']],
])('choosing another stage and then the first one again changes nothing: %s', async (_, deal, stages) => {
  expect(await saveAfter(deal, stages)).toEqual({ name: 'Renewal 2027' })
})

it('a won deal opened again keeps its close date, even by way of Lost', async () => {
  expect(await saveAfter(WON, ['Lost', 'New'])).toEqual({
    name: 'Renewal 2027',
    stage: 'New',
    probability: 10,
    close_date: '2026-06-10',
  })
})

it('what was typed before choosing another stage is put back with the first one', async () => {
  const user = await show({ deal: DEAL })
  await user.clear(probability())
  await user.type(probability(), '70')
  await user.selectOptions(stage(), 'Won')
  await user.selectOptions(stage(), 'Proposal')
  expect(probability()).toHaveValue('70')
  expect(closeDate()).toBe('12/1/2026')
})

it.each([
  ['New', ['Won', 'New']],
  ['Won', ['New']],
] as const)(
  "a new deal started in %s doesn't keep today as its close date once its stage is open",
  async (first, stages) => {
    const user = await show({ start: { stage: first } })
    for (const name of stages) await user.selectOptions(stage(), name)
    expect(closeDate()).toBe('mm/dd/yyyy')
  },
)

it('an edit sends only what changed', async () => {
  const user = await show({ deal: DEAL })
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), ' 2027{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({ method: 'PATCH', url: '/api/deals/9', body: { name: 'Renewal 2027' } })
})

it('a new stage is always sent with its probability and close date', async () => {
  const user = await show({ deal: DEAL })
  await user.selectOptions(stage(), 'Qualified')
  await user.click(screen.getByRole('button', { name: 'Save deal' }))
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toEqual({ stage: 'Qualified', probability: 25, close_date: '2026-12-01' })
})

it('choosing a main contact fills in an empty organization with theirs', async () => {
  const user = await show()
  await user.type(contact(), 'maria')
  await user.click(await screen.findByRole('option', { name: /Maria Lopez/ }))
  expect(contact()).toHaveValue('Maria Lopez')
  expect(organization()).toHaveValue('Harbor Foods')
})

it('choosing a main contact leaves an organization that is already filled in', async () => {
  const user = await show({ deal: DEAL })
  await user.type(contact(), 'alice')
  await user.click(await screen.findByRole('option', { name: /Alice Wren/ }))
  expect(organization()).toHaveValue('Harbor Foods')
})

it('a new organization and contact can be added by typing their names', async () => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work')
  await user.type(organization(), 'Quayside Events')
  await user.click(await screen.findByRole('option', { name: 'Add "Quayside Events"' }))
  await user.type(contact(), 'Sofia Marino')
  await user.click(await screen.findByRole('option', { name: 'Add "Sofia Marino"' }))
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ new_organization: 'Quayside Events', new_main_contact: 'Sofia Marino' })
})

it('a name typed but not chosen is never dropped without saying so', async () => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work')
  await user.type(organization(), 'Quayside')
  await user.tab()
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  expect(organization()).toHaveAccessibleDescription('Choose a name from the list, or choose Add to create it.')
  expect(sent).toHaveLength(0)
})

it('Enter chooses the record whose whole name was typed, then saves', async () => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work')
  await user.type(contact(), 'maria lopez{Enter}')
  expect(contact()).toHaveValue('Maria Lopez')
  expect(organization()).toHaveValue('Harbor Foods')
  expect(sent).toHaveLength(0)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ main_contact_id: 5, organization_id: 1 })
})

it('Enter takes the option the arrow keys are on, even after a whole name', async () => {
  const user = await show()
  await user.type(organization(), 'Harbor Foods{ArrowDown}{ArrowDown}{Enter}')
  expect(screen.getByText('Harbor Foods will be added when you save.')).toBeInTheDocument()
})

it.each([
  ['12.50', 'Use whole dollars, without cents.'],
  ['lots', 'Enter an amount, such as $48,000.'],
])('explains why the value "%s" is refused', async (typed, problem) => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Value/ }), `${typed}{Enter}`)
  expect(screen.getByRole('textbox', { name: /^Value/ })).toHaveAccessibleDescription(problem)
  expect(sent).toHaveLength(0)
})

it('Enter saves from the date and the stage too', async () => {
  const user = await show({ deal: DEAL })
  await user.click(within(screen.getByRole('group', { name: /^Close date/ })).getAllByRole('spinbutton')[0]!)
  await user.keyboard('12312026{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toEqual({ close_date: '2026-12-31' })
})

const partOfDate = (place: 0 | 1 | 2) =>
  within(screen.getByRole('group', { name: /^Close date/ })).getAllByRole('spinbutton')[place]!
const UNFINISHED = 'Finish the date, or clear it.'

it.each(['Enter', 'the button'])(
  'a date with a part deleted is refused, not saved as another date, with %s',
  async (how) => {
    const user = await show({ deal: { ...DEAL, close_date: '2026-12-23' } })
    await user.click(partOfDate(1))
    await user.keyboard('{Backspace}{Backspace}')
    expect(closeDate()).toBe('12/dd/2026')
    if (how === 'Enter') await user.keyboard('{Enter}')
    else await user.click(screen.getByRole('button', { name: 'Save deal' }))
    expect(await screen.findByText(UNFINISHED)).toBeInTheDocument()
    expect(closeDate()).toBe('12/dd/2026')
    expect(sent).toHaveLength(0)
  },
)

const NO_SUCH_DATE = "There's no such date. Check the day."

it.each([
  ['typed over another one', '2026-10-31', '2'],
  ['typed in an empty box', null, '02312026'],
])("a date that doesn't exist is refused when it's %s", async (_, close_date, typed) => {
  const user = await show({ deal: { ...DEAL, close_date } })
  await user.click(partOfDate(0))
  await user.keyboard(typed)
  expect(closeDate()).toBe('2/31/2026')
  await user.keyboard('{Enter}')
  expect(await screen.findByText(NO_SUCH_DATE)).toBeInTheDocument()
  expect(sent).toHaveLength(0)
})

it.each([
  ['typed over another one', '2026-10-31', '2'],
  ['typed in an empty box', null, '02312026'],
])(
  "Save doesn't quietly move a date that doesn't exist, %s, until the new day has been seen",
  async (_, close_date, typed) => {
    const user = await show({ deal: { ...DEAL, close_date } })
    await user.click(partOfDate(0))
    await user.keyboard(typed)
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    expect(await screen.findByText(NO_SUCH_DATE)).toBeInTheDocument()
    expect(closeDate()).toBe('2/28/2026')
    expect(sent).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body).toEqual({ close_date: '2026-02-28' })
  },
)

it('picking the same day from the calendar puts back a part that was deleted', async () => {
  const user = await show({ deal: DEAL })
  await user.click(partOfDate(1))
  await user.keyboard('{Backspace}')
  expect(closeDate()).toBe('12/dd/2026')
  await user.click(screen.getByRole('button', { name: /^Choose close date/ }))
  await user.click(await screen.findByRole('button', { name: /December 1, 2026/ }))
  await waitFor(() => expect(closeDate()).toBe('12/1/2026'))
})

it('the message about a half-typed date goes once the rest is typed', async () => {
  const user = await show()
  await user.click(partOfDate(0))
  await user.keyboard('12{Enter}')
  await screen.findByText(UNFINISHED)
  await user.click(partOfDate(1))
  await user.keyboard('312026')
  expect(closeDate()).toBe('12/31/2026')
  await waitFor(() => expect(screen.queryByText(UNFINISHED)).not.toBeInTheDocument())
})

it('the message about a half-typed date goes once Won fills it in', async () => {
  const user = await show()
  await user.click(partOfDate(0))
  await user.keyboard('12{Enter}')
  await screen.findByText(UNFINISHED)
  await user.selectOptions(stage(), 'Won')
  expect(closeDate()).toBe('10/15/2026')
  await waitFor(() => expect(screen.queryByText(UNFINISHED)).not.toBeInTheDocument())
})

it('a date that is only half typed is refused', async () => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work')
  await user.click(within(screen.getByRole('group', { name: /^Close date/ })).getAllByRole('spinbutton')[0]!)
  await user.keyboard('12{Enter}')
  expect(await screen.findByText('Finish the date, or clear it.')).toBeInTheDocument()
  expect(sent).toHaveLength(0)
})

it('a date that is only half typed can be cleared, and typed again', async () => {
  const user = await show()
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'New work')
  await user.click(within(screen.getByRole('group', { name: /^Close date/ })).getAllByRole('spinbutton')[0]!)
  await user.keyboard('12{Enter}')
  await screen.findByText('Finish the date, or clear it.')
  await user.click(screen.getByRole('button', { name: 'Clear close date' }))
  expect(closeDate()).toBe('mm/dd/yyyy')
  await waitFor(() => expect(screen.queryByText('Finish the date, or clear it.')).not.toBeInTheDocument())
  await user.keyboard('12312026{Enter}')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ close_date: '2026-12-31' })
})

it.each([
  ['half typed', null, 0, '1122', '11/22/yyyy'],
  ['with a part deleted', '2026-12-03', 1, '{Backspace}', '12/dd/2026'],
] as const)('asks before losing a date %s', async (_, close_date, part, typed, shown) => {
  const onClose = vi.fn()
  const user = await show({ deal: { ...DEAL, close_date }, onClose })
  await user.click(partOfDate(part))
  await user.keyboard(typed)
  for (const leave of [
    () => user.keyboard('{Escape}'),
    () => user.click(screen.getByRole('button', { name: 'Cancel' })),
  ]) {
    expect(closeDate()).toBe(shown)
    await leave()
    expect(screen.getByText('Leave without saving?')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement))
  }
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(onClose).toHaveBeenCalledOnce()
})

it("asks before losing a date that doesn't exist", async () => {
  const onClose = vi.fn()
  const user = await show({ onClose })
  await user.click(partOfDate(0))
  await user.keyboard('02312026')
  expect(closeDate()).toBe('2/31/2026')
  await user.keyboard('{Escape}')
  expect(screen.getByText('Leave without saving?')).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
})

it('asks nothing once a half-typed date is cleared', async () => {
  const onClose = vi.fn()
  const user = await show({ onClose })
  await user.click(partOfDate(0))
  await user.keyboard('1122')
  await user.click(screen.getByRole('button', { name: 'Clear close date' }))
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledOnce()
})
