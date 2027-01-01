import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, aDeal, anOrganization, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const HARBOR = {
  ...anOrganization({ website: 'https://harborfoods.example/' }),
  contacts: [aContact(), aContact({ id: 2, name: 'Alice Wren', job_title: null, status: 'Customer' })],
  deals: [aDeal()],
}
const BARE = {
  ...anOrganization({ website: null, industry: null, notes: null, open_value: 0 }),
  contacts: [],
  deals: [],
}

const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')

/** The value shown beside a name in the details. */
const detail = (name: string) => screen.getByText(name, { selector: 'dt' }).nextElementSibling as HTMLElement

async function showOrganization(replies: Record<string, unknown> = {}) {
  const fake = fakeBackend({
    'GET /organizations/1': HARBOR,
    'GET /organizations': [anOrganization()],
    'GET /contacts': HARBOR.contacts,
    ...replies,
  })
  const app = showApp('/organizations/1')
  await screen.findByRole('heading', { level: 1, name: 'Harbor Foods' })
  return { ...app, ...fake }
}

it("shows the organization's details and open pipeline value", async () => {
  await showOrganization()
  expect(detail('Industry')).toHaveTextContent('Food')
  expect(detail('Open pipeline')).toHaveTextContent('$12,000')
  expect(detail('Notes')).toHaveTextContent('Buys in spring.')
})

it('opens the website in a new tab', async () => {
  await showOrganization()
  const website = screen.getByRole('link', { name: 'harborfoods.example' })
  expect(website).toHaveAttribute('href', 'https://harborfoods.example/')
  expect(website).toHaveAttribute('target', '_blank')
})

it('says what was never added, and that nothing is linked', async () => {
  await showOrganization({ 'GET /organizations/1': BARE })
  for (const name of ['Industry', 'Website', 'Notes']) expect(detail(name)).toHaveTextContent('Not added')
  expect(detail('Open pipeline')).toHaveTextContent('$0')
  expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
  expect(screen.getByText('No deals yet.')).toBeInTheDocument()
})

it('lists its contacts and deals, each linking to its page', async () => {
  await showOrganization()
  expect(screen.getByRole('link', { name: 'Maria Lopez' })).toHaveAttribute('href', '/contacts/1')
  expect(screen.getByRole('link', { name: 'Alice Wren' })).toHaveAttribute('href', '/contacts/2')
  const [maria, alice] = screen.getAllByRole('listitem')
  expect(maria).toHaveTextContent('Buyer')
  expect(maria).toHaveTextContent('Qualified')
  expect(alice).toHaveTextContent('Customer')
  expect(screen.getByRole('link', { name: 'Fleet renewal' })).toHaveAttribute('href', '/deals/1')
})

it('shows a contact added here in its list', async () => {
  const { user, replies } = await showOrganization({
    'GET /organizations/1': BARE,
    'POST /contacts': aContact({ id: 3, name: 'Sofia Marino' }),
  })
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Sofia Marino')
  replies['GET /organizations/1'] = { ...BARE, contacts: [aContact({ id: 3, name: 'Sofia Marino' })] }
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('link', { name: 'Sofia Marino' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('closes the contact form without adding anything', async () => {
  const { user, sent } = await showOrganization()
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(savesSent(sent)).toEqual([])
})

it('adds a deal already linked to it', async () => {
  const { user, sent } = await showOrganization({
    'POST /deals': { deal: aDeal({ id: 2, name: 'Spring order' }), stage_change_id: null, new_customer: null },
  })
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  const dialog = screen.getByRole('dialog', { name: 'Add deal' })
  expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await user.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Spring order{Enter}')
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]).toMatchObject({ path: '/deals', body: { name: 'Spring order', organization_id: 1 } })
})

it('is edited from its own page, which then shows the change', async () => {
  const { user, sent, replies } = await showOrganization({ 'PATCH /organizations/1': anOrganization() })
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
  const notes = within(dialog).getByRole('textbox', { name: 'Notes' })
  await user.clear(notes)
  await user.type(notes, 'Buys in autumn.')
  replies['GET /organizations/1'] = { ...HARBOR, notes: 'Buys in autumn.' }
  await user.click(within(dialog).getByRole('button', { name: 'Save organization' }))
  await waitFor(() => expect(detail('Notes')).toHaveTextContent('Buys in autumn.'))
  expect(savesSent(sent)).toEqual([{ method: 'PATCH', path: '/organizations/1', body: { notes: 'Buys in autumn.' } }])
})

it('is deleted from its own page, which goes back to the table', async () => {
  const { user, router, sent } = await showOrganization({
    'GET /organizations/1/delete-preview': { contacts: 1, deals: 0, entries: 0, open_follow_ups: 0 },
    'DELETE /organizations/1': null,
  })
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(await screen.findByText('1 linked contact will stay, without an organization.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Delete organization' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/organizations'))
  expect(savesSent(sent)).toEqual([{ method: 'DELETE', path: '/organizations/1', body: undefined }])
})

it.each(['/organizations/99', '/organizations/new'])(
  'says an organization that is gone no longer exists, at %s',
  async (address) => {
    fakeBackend()
    showApp(address)
    expect(await screen.findByRole('heading', { name: 'This organization no longer exists' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all organizations' })).toHaveAttribute('href', '/organizations')
  },
)
