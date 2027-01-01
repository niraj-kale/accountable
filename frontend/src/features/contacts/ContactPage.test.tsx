import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, aDeal, anOrganization, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const MARIA = { ...aContact(), deals: [aDeal()] }
const BARE = {
  ...aContact({
    email: null,
    phone: null,
    job_title: null,
    organization_id: null,
    organization_name: null,
    last_activity: null,
  }),
  deals: [],
}

const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')

/** The value shown beside a name in the details. */
const detail = (name: string) => screen.getByText(name, { selector: 'dt' }).nextElementSibling as HTMLElement

async function showContact(replies: Record<string, unknown> = {}) {
  const fake = fakeBackend({
    'GET /contacts/1': MARIA,
    'GET /contacts/1/timeline': [],
    'GET /contacts': [aContact()],
    'GET /organizations': [anOrganization()],
    ...replies,
  })
  const app = showApp('/contacts/1')
  await screen.findByRole('heading', { level: 1, name: /^Maria Lopez/ })
  return { ...app, ...fake }
}

it("shows the contact's details and status", async () => {
  await showContact()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Qualified')
  expect(within(detail('Organization')).getByRole('link', { name: 'Harbor Foods' })).toHaveAttribute(
    'href',
    '/organizations/1',
  )
  expect(detail('Job title')).toHaveTextContent('Buyer')
})

it("opens email and phone in the computer's own apps", async () => {
  await showContact()
  expect(screen.getByRole('link', { name: 'maria@harborfoods.example' })).toHaveAttribute(
    'href',
    'mailto:maria@harborfoods.example',
  )
  expect(screen.getByRole('link', { name: '555 0100' })).toHaveAttribute('href', 'tel:555 0100')
})

it('says which details were never added', async () => {
  await showContact({ 'GET /contacts/1': BARE })
  for (const name of ['Organization', 'Job title', 'Email', 'Phone']) {
    expect(detail(name)).toHaveTextContent('Not added')
    expect(within(detail(name)).queryByRole('link')).not.toBeInTheDocument()
  }
  expect(screen.getByText('No deals yet.')).toBeInTheDocument()
})

it('lists their deals, each linking to its page', async () => {
  await showContact()
  expect(screen.getByRole('link', { name: 'Fleet renewal' })).toHaveAttribute('href', '/deals/1')
})

it('adds a deal with them as main contact', async () => {
  const { user, sent } = await showContact({
    'POST /deals': { deal: aDeal({ id: 2, name: 'Spring order' }), stage_change_id: null, new_customer: null },
  })
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('combobox', { name: 'Main contact' })).toHaveValue('Maria Lopez')
  expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await user.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Spring order{Enter}')
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]).toMatchObject({
    path: '/deals',
    body: { name: 'Spring order', main_contact_id: 1, organization_id: 1 },
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('closes the deal form without adding anything', async () => {
  const { user, sent } = await showContact()
  await user.click(screen.getByRole('button', { name: 'Add deal' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(savesSent(sent)).toEqual([])
})

it('logs an activity on the contact', async () => {
  const { user, sent } = await showContact({ 'POST /activities': { type: 'Call' } })
  await user.type(screen.getByRole('textbox', { name: /^What happened/ }), 'Agreed the price')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]).toMatchObject({
    path: '/activities',
    body: { contact_id: 1, type: 'Call', description: 'Agreed the price' },
  })
})

it('is edited from its own page, which then shows the change', async () => {
  const { user, sent, replies } = await showContact({ 'PATCH /contacts/1': aContact() })
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Status' }), 'Customer')
  replies['GET /contacts/1'] = { ...MARIA, status: 'Customer' }
  await user.click(within(dialog).getByRole('button', { name: 'Save contact' }))
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Customer'))
  expect(savesSent(sent)).toEqual([{ method: 'PATCH', path: '/contacts/1', body: { status: 'Customer' } }])
})

it('is deleted from its own page, which goes back to the table', async () => {
  const { user, router, sent } = await showContact({
    'GET /contacts/1/delete-preview': { contacts: 0, deals: 0, entries: 0, open_follow_ups: 0 },
    'DELETE /contacts/1': null,
  })
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(await screen.findByText('Nothing else will change.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Delete contact' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/contacts'))
  expect(savesSent(sent)).toEqual([{ method: 'DELETE', path: '/contacts/1', body: undefined }])
})

it.each(['/contacts/99', '/contacts/abc'])('says a contact that is gone no longer exists, at %s', async (address) => {
  fakeBackend()
  showApp(address)
  expect(await screen.findByRole('heading', { name: 'This contact no longer exists' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'See all contacts' })).toHaveAttribute('href', '/contacts')
})
