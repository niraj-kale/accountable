import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { anOrganization, failure, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const HARBOR = anOrganization({ website: 'https://harborfoods.example/', contact_count: 3, deal_count: 2 })
const WREN = anOrganization({
  id: 2,
  name: 'Wren & Co',
  website: 'http://wren.example/studio',
  industry: 'Design',
  contact_count: 1,
  deal_count: 0,
  open_value: 48_000,
})
const ALDER = anOrganization({
  id: 3,
  name: 'Alder Works',
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  deal_count: 0,
  open_value: 0,
})

const bodyRows = () => screen.getAllByRole('row').slice(1)
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .slice(0, -1)
    .map((cell) => cell.textContent)
const names = () => bodyRows().map((row) => cells(row)[0])
const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')

async function showOrganizations(replies: Record<string, unknown> = {}) {
  const fake = fakeBackend({ 'GET /organizations': [HARBOR, WREN, ALDER], ...replies })
  const app = showApp('/organizations')
  await screen.findByRole('table')
  return { ...app, ...fake }
}

it('lists each organization with its counts and open pipeline', async () => {
  await showOrganizations()
  expect(
    screen
      .getAllByRole('columnheader')
      .slice(0, -1)
      .map((c) => c.textContent),
  ).toEqual(['Name', 'Industry', 'Website', 'Contacts', 'Deals', 'Open pipeline'])
  expect(bodyRows().map(cells)).toEqual([
    ['Alder Works', '', '', '0', '0', '$0'],
    ['Harbor Foods', 'Food', 'harborfoods.example', '3', '2', '$12,000'],
    ['Wren & Co', 'Design', 'wren.example/studio', '1', '0', '$48,000'],
  ])
})

it('sorts the open pipeline by amount', async () => {
  const { user } = await showOrganizations()
  await user.click(screen.getByRole('button', { name: 'Open pipeline' }))
  expect(names()).toEqual(['Alder Works', 'Harbor Foods', 'Wren & Co'])
  await user.click(screen.getByRole('button', { name: 'Open pipeline' }))
  expect(names()).toEqual(['Wren & Co', 'Harbor Foods', 'Alder Works'])
})

it.each([
  ['name', 'alder', 'Alder Works'],
  ['industry', 'design', 'Wren & Co'],
  ['website', 'harborfoods.ex', 'Harbor Foods'],
])('searches by %s', async (_, typed, found) => {
  const { user } = await showOrganizations()
  await user.type(screen.getByRole('searchbox', { name: 'Search organizations' }), typed)
  expect(names()).toEqual([found])
})

it("opens an organization's page when its name is clicked", async () => {
  const { user, router } = await showOrganizations({
    'GET /organizations/1': { ...HARBOR, contacts: [], deals: [] },
  })
  await user.click(screen.getByRole('link', { name: 'Harbor Foods' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Harbor Foods' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/organizations/1')
})

it('says what will appear when there are none, and adds the first one', async () => {
  const { sent } = fakeBackend({
    'GET /organizations': [],
    'POST /organizations': anOrganization({ name: 'Quayside Events' }),
  })
  const { user } = showApp('/organizations')
  expect(await screen.findByRole('heading', { name: 'No organizations yet' })).toBeInTheDocument()
  expect(screen.getByText('Add the companies you sell to, then link their contacts and deals.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add organization' }))
  expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveFocus()
  await user.keyboard('Quayside Events{Enter}')
  expect(await screen.findByText('Quayside Events added.')).toBeInTheDocument()
  expect(savesSent(sent)).toEqual([
    {
      method: 'POST',
      path: '/organizations',
      body: { name: 'Quayside Events', website: '', industry: '', notes: '' },
    },
  ])
})

it('sends only what changed when edited from its row', async () => {
  const { user, sent } = await showOrganizations({ 'PATCH /organizations/1': HARBOR })
  await user.click(screen.getByRole('button', { name: 'Edit Harbor Foods' }))
  const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
  const industry = within(dialog).getByRole('textbox', { name: 'Industry' })
  expect(industry).toHaveValue('Food')
  await user.clear(industry)
  await user.type(industry, 'Wholesale{Enter}')
  expect(await screen.findByText('Harbor Foods saved.')).toBeInTheDocument()
  expect(savesSent(sent)).toEqual([{ method: 'PATCH', path: '/organizations/1', body: { industry: 'Wholesale' } }])
})

it('says what deleting will unlink, then deletes', async () => {
  const { user, sent, replies } = await showOrganizations({
    'GET /organizations/1/delete-preview': { contacts: 3, deals: 2, entries: 0, open_follow_ups: 0 },
    'DELETE /organizations/1': null,
  })
  await user.click(screen.getByRole('button', { name: 'Delete Harbor Foods' }))
  const question = screen.getByRole('alertdialog', { name: 'Delete Harbor Foods?' })
  expect(
    await within(question).findByText('3 linked contacts and 2 linked deals will stay, without an organization.'),
  ).toBeInTheDocument()
  replies['GET /organizations'] = [WREN, ALDER]
  await user.click(within(question).getByRole('button', { name: 'Delete organization' }))
  expect(await screen.findByText('Harbor Foods deleted.')).toBeInTheDocument()
  expect(savesSent(sent)).toEqual([{ method: 'DELETE', path: '/organizations/1', body: undefined }])
  await waitFor(() => expect(names()).toEqual(['Alder Works', 'Wren & Co']))
})

it('says why the organizations did not load, and tries again', async () => {
  const fake = fakeBackend({ 'GET /organizations': failure(500, 'Something went wrong in Accountable.') })
  const { user } = showApp('/organizations')
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
  fake.replies['GET /organizations'] = [HARBOR]
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('link', { name: 'Harbor Foods' })).toBeInTheDocument()
})
