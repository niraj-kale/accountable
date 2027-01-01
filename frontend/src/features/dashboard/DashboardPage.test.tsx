import { screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Dashboard, FunnelStage, Month, Recent } from '../../api/types'
import { aContact, aDashboard, failure, fakeBackend, showApp } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const MONTHS: Month[] = [
  { month: '2026-08-01', value: 0, count: 0 },
  { month: '2026-09-01', value: 20_000, count: 1 },
  { month: '2026-10-01', value: 48_000, count: 2 },
]

const FUNNEL: FunnelStage[] = [
  { stage: 'New', value: 100_000, carried_on: null },
  { stage: 'Qualified', value: 80_000, carried_on: 80 },
  { stage: 'Proposal', value: 40_000, carried_on: 50 },
  { stage: 'Negotiation', value: 0, carried_on: 0 },
  { stage: 'Won', value: 0, carried_on: null },
]

const aFullDashboard = (changes: Partial<Dashboard> = {}) => aDashboard({ months: MONTHS, funnel: FUNNEL, ...changes })

const anEntry = (changes: Partial<Recent>): Recent => ({
  kind: 'activity',
  id: 1,
  on: '2026-10-14',
  type: 'Call',
  description: 'Agreed the new price',
  from_stage: null,
  to_stage: null,
  contact_id: 7,
  deal_id: null,
  name: 'Maria Lopez',
  organization_name: 'Harbor Foods',
  ...changes,
})

function showDashboard(changes: Partial<Dashboard> = {}) {
  const backend = fakeBackend({ 'GET /dashboard': aFullDashboard(changes) })
  return { ...backend, ...showApp('/') }
}

const panel = (name: string) => screen.findByRole('region', { name })

const figure = (name: string) => screen.getByText(name, { selector: 'dt' }).parentElement

const rowsOf = (name: string) =>
  within(screen.getByRole('table', { name }))
    .getAllByRole('row')
    .map((row) => Array.from(row.children, (cell) => cell.textContent))

it("heads the page with today's date and what needs attention", async () => {
  showDashboard({ late_count: 2 })
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
    '2 deals are running late. No follow-ups are overdue.',
  )
  expect(screen.getByText('Thursday,', { exact: false })).toHaveTextContent('Thursday, Oct 15, 2026')
})

it('shows revenue won, the open pipeline, expected revenue and the win rate', async () => {
  showDashboard({
    won_this_month: 48_000,
    won_last_month: 20_000,
    open_value: 525_300,
    open_count: 1_200,
    late_count: 3,
    expected_revenue: 228_565,
    win_rate: 63,
    won_count: 20,
    closed_count: 32,
  })
  await panel('Follow-ups')
  expect(figure('Revenue won this month')).toHaveTextContent('$48,000')
  expect(figure('Revenue won this month')).toHaveTextContent('$20,000 last month')
  expect(figure('Open pipeline')).toHaveTextContent('$525,300')
  expect(figure('Open pipeline')).toHaveTextContent('1,200 open deals, 3 late')
  expect(figure('Expected revenue')).toHaveTextContent('$228,565')
  expect(figure('Win rate')).toHaveTextContent('63%')
  expect(figure('Win rate')).toHaveTextContent('20 of 32 closed in 12 months')
})

it('says there is no win rate yet when nothing closed', async () => {
  showDashboard({ open_count: 1 })
  await panel('Follow-ups')
  expect(figure('Win rate')).toHaveTextContent('None yet')
  expect(figure('Win rate')).toHaveTextContent('Nothing closed in 12 months')
  expect(figure('Open pipeline')).toHaveTextContent('1 open deal, 0 late')
})

it("gives each monthly chart's figures to a screen reader", async () => {
  showDashboard()
  await panel('Follow-ups')
  expect(rowsOf('Revenue won by month')).toEqual([
    ['Month', 'Revenue won'],
    ['Aug 2026', '$0'],
    ['Sep 2026', '$20,000'],
    ['Oct 2026', '$48,000'],
  ])
  expect(rowsOf('Deals won by month')).toEqual([
    ['Month', 'Deals won'],
    ['Aug 2026', '0'],
    ['Sep 2026', '1'],
    ['Oct 2026', '2'],
  ])
})

it('shows the value, expected revenue and number of deals in each open stage', async () => {
  showDashboard({
    open_stages: [
      { stage: 'New', value: 10_000, expected: 1_000, count: 2 },
      { stage: 'Qualified', value: 0, expected: 0, count: 0 },
      { stage: 'Proposal', value: 30_000, expected: 15_000, count: 1 },
    ],
  })
  const stages = within(await panel('Open pipeline by stage'))
  expect(rowsOf('Open pipeline by stage')).toEqual([
    ['Stage', 'Value', 'Expected revenue', 'Deals'],
    ['New', '$10,000', '$1,000', '2'],
    ['Qualified', '$0', '$0', '0'],
    ['Proposal', '$30,000', '$15,000', '1'],
  ])
  expect(stages.getByText('expected from 2 deals', { exact: false })).toHaveTextContent('$1,000 expected from 2 deals')
  expect(stages.getByText('expected from 0 deals', { exact: false })).toHaveTextContent('$0 expected from 0 deals')
  expect(stages.getByText('expected from 1 deal', { exact: false })).toHaveTextContent('$15,000 expected from 1 deal')
})

it('shows the value that reached each stage of the funnel and the share that carried on', async () => {
  showDashboard()
  const funnel = within(await panel('Sales funnel'))
  expect(rowsOf('Sales funnel')).toEqual([
    ['Stage', 'Value that reached it', 'Carried on from the stage before'],
    ['New', '$100,000', ''],
    ['Qualified', '$80,000', '80%'],
    ['Proposal', '$40,000', '50%'],
    ['Negotiation', '$0', '0%'],
    ['Won', '$0', ''],
  ])
  expect(funnel.getByText('All deals')).toBeInTheDocument()
  expect(funnel.getByText('80% carried on')).toBeInTheDocument()
  expect(funnel.getByText('0% carried on')).toBeInTheDocument()
  expect(funnel.getAllByText(/carried on$/)).toHaveLength(3)
})

it('draws an empty funnel when no value has reached any stage', async () => {
  showDashboard({ funnel: FUNNEL.map(({ stage }) => ({ stage, value: 0, carried_on: null })) })
  const funnel = within(await panel('Sales funnel'))
  expect(funnel.getByText('All deals')).toBeInTheDocument()
  expect(funnel.queryByText(/carried on$/)).not.toBeInTheDocument()
})

it('lists recent calls, emails, notes and changes of stage, with who they were about and when', async () => {
  showDashboard({
    recent: [
      anEntry({ id: 1 }),
      anEntry({ id: 2, type: 'Email', description: 'Sent the quote', organization_name: null }),
      anEntry({ id: 3, type: 'Note', description: 'Buys in spring', on: '2026-10-02' }),
      anEntry({
        id: 1,
        kind: 'stage',
        type: null,
        description: null,
        from_stage: 'Proposal',
        to_stage: 'Negotiation',
        contact_id: null,
        deal_id: 5,
        name: 'Fleet renewal',
      }),
    ],
  })
  const [call, email, note, stage] = within(await panel('Recent activity')).getAllByRole('listitem')
  expect(call).toHaveTextContent('Agreed the new price')
  expect(call).toHaveTextContent('Maria Lopez, Harbor Foods')
  expect(call).toHaveTextContent('Oct 14, 2026')
  expect(within(call!).getByLabelText('Call')).toBeInTheDocument()
  expect(email).toHaveTextContent('Sent the quote')
  expect(within(email!).getByRole('link')).toHaveAccessibleName('Maria Lopez')
  expect(within(email!).getByLabelText('Email')).toBeInTheDocument()
  expect(note).toHaveTextContent('Oct 2, 2026')
  expect(within(note!).getByLabelText('Note')).toBeInTheDocument()
  expect(stage).toHaveTextContent('Moved from Proposal to Negotiation')
  expect(within(stage!).getByLabelText('Stage')).toBeInTheDocument()
})

it('says what will appear in recent activity when there is none', async () => {
  showDashboard()
  expect(await panel('Recent activity')).toHaveTextContent(
    'Nothing yet. Calls, notes, emails and changes of stage will appear here.',
  )
})

it.each([
  ['a contact', { contact_id: 7, deal_id: null, name: 'Maria Lopez' }, '/contacts/7'],
  ['a deal', { contact_id: null, deal_id: 5, name: 'Fleet renewal' }, '/deals/5'],
])('links recent activity on %s to its page', async (_, about, address) => {
  const { user, router } = showDashboard({ recent: [anEntry(about)] })
  await user.click(await screen.findByRole('link', { name: `${about.name}, Harbor Foods` }))
  expect(router.state.location.pathname).toBe(address)
})

it('with no records, says what will appear and offers to add a contact', async () => {
  const { user } = showDashboard({ empty: true })
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('A clean slate.')
  expect(screen.getByRole('heading', { name: 'Nothing to show yet' })).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Follow-ups' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add contact' })
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('shows the new figures once the first contact is added', async () => {
  const { user, replies, sent } = showDashboard({ empty: true })
  await user.click(await screen.findByRole('button', { name: 'Add contact' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Add contact' }))
  replies['GET /organizations'] = []
  replies['POST /contacts'] = aContact()
  replies['GET /dashboard'] = aFullDashboard()
  await user.type(dialog.getByRole('textbox', { name: /^Name/ }), 'Maria Lopez')
  await user.click(dialog.getByRole('button', { name: 'Add contact' }))
  expect(await panel('Follow-ups')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    'Nothing is overdue and no deals are running late.',
  )
  expect(sent).toContainEqual(expect.objectContaining({ method: 'POST', path: '/contacts' }))
})

it("says why the dashboard didn't load, and loads it on Try again", async () => {
  const { replies, user } = showDashboard()
  replies['GET /dashboard'] = failure(500, 'Something went wrong in Accountable.')
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
  replies['GET /dashboard'] = aFullDashboard()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await panel('Follow-ups')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
