import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, aDeal, anOrganization, failure, fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const organizationPage = {
  ...anOrganization({ website: 'https://harborfoods.example/' }),
  contacts: [aContact()],
  deals: [aDeal({ late: true })],
}
const contactPage = { ...aContact(), deals: [] }
const nothingAffected = { contacts: 0, deals: 0, entries: 0, open_follow_ups: 0 }

const withContactPage = () =>
  fakeBackend({
    'GET /contacts': [],
    'GET /organizations': [anOrganization()],
    'GET /contacts/1': contactPage,
    'GET /contacts/1/timeline': [],
    'GET /contacts/1/delete-preview': nothingAffected,
    'DELETE /contacts/1': null,
  })

const section = (name: string) => within(screen.getByRole('region', { name }))
const title = () => screen.getByRole('heading', { level: 1 })

it("shows an organization's details, with its website opening in a new tab", async () => {
  fakeBackend({ 'GET /organizations/1': organizationPage })
  showApp('/organizations/1')
  await screen.findByRole('heading', { level: 1, name: 'Harbor Foods' })
  const details = section('Details')
  expect(details.getByText('Food')).toBeInTheDocument()
  expect(details.getByText('Buys in spring.')).toBeInTheDocument()
  expect(details.getByText('$12,000')).toBeInTheDocument()
  expect(details.getByRole('link', { name: 'harborfoods.example' })).toHaveAttribute('target', '_blank')
  await waitFor(() => expect(document.title).toBe('Harbor Foods | Accountable'))
})

it("shows an organization's contacts and deals, each linking to its page", async () => {
  fakeBackend({ 'GET /organizations/1': organizationPage })
  showApp('/organizations/1')
  await screen.findByRole('heading', { level: 1, name: 'Harbor Foods' })
  const contacts = section('Contacts')
  expect(contacts.getByRole('link', { name: 'Maria Lopez' })).toHaveAttribute('href', '/contacts/1')
  expect(contacts.getByText('Buyer')).toBeInTheDocument()
  expect(contacts.getByText('Qualified')).toBeInTheDocument()
  const deals = section('Deals')
  expect(deals.getByRole('link', { name: 'Fleet renewal' })).toHaveAttribute('href', '/deals/1')
  for (const shown of ['Proposal', 'Late', '$12,000', 'Nov 20, 2026']) {
    expect(deals.getByText(shown)).toBeInTheDocument()
  }
})

it('says when an organization has no contacts or deals', async () => {
  fakeBackend({ 'GET /organizations/1': { ...organizationPage, contacts: [], deals: [] } })
  showApp('/organizations/1')
  expect(await screen.findByText('No contacts yet.')).toBeInTheDocument()
  expect(screen.getByText('No deals yet.')).toBeInTheDocument()
})

it("shows a contact's status, and links that open the email and phone apps", async () => {
  withContactPage()
  showApp('/contacts/1')
  await screen.findByRole('link', { name: 'maria@harborfoods.example' })
  expect(title()).toHaveTextContent('Maria Lopez')
  expect(title()).toHaveTextContent('Qualified')
  expect(screen.getByRole('link', { name: 'maria@harborfoods.example' })).toHaveAttribute(
    'href',
    'mailto:maria@harborfoods.example',
  )
  expect(screen.getByRole('link', { name: '555 0100' })).toHaveAttribute('href', 'tel:555 0100')
  expect(section('Details').getByRole('link', { name: 'Harbor Foods' })).toHaveAttribute('href', '/organizations/1')
})

it('says which details have not been added', async () => {
  const backend = withContactPage()
  backend.replies['GET /contacts/1'] = {
    ...contactPage,
    organization_id: null,
    organization_name: null,
    job_title: null,
    email: null,
    phone: null,
  }
  showApp('/contacts/1')
  await screen.findByRole('region', { name: 'Details' })
  expect(section('Details').getAllByText('Not added')).toHaveLength(4)
})

it('says when a record no longer exists, and leads back to the table', async () => {
  fakeBackend({ 'GET /contacts': [] })
  const { user, router } = showApp('/contacts/9')
  expect(await screen.findByRole('heading', { name: 'This contact no longer exists' })).toBeInTheDocument()
  expect(screen.getByText('It may have been deleted, or the address may be wrong.')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'See all contacts' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/contacts'))
})

it('treats an address that is not a number as a record that is gone', async () => {
  const backend = fakeBackend()
  showApp('/deals/abc')
  expect(await screen.findByRole('heading', { name: 'This deal no longer exists' })).toBeInTheDocument()
  expect(backend.sent.map(({ path }) => path)).toEqual(['/meta'])
})

it('a record page that cannot load says why, and loads when tried again', async () => {
  const backend = withContactPage()
  backend.replies['GET /contacts/1'] = failure(500, 'Something went wrong in Accountable.')
  const { user } = showApp('/contacts/1')
  expect(await screen.findByText('Something went wrong in Accountable.')).toBeInTheDocument()
  backend.replies['GET /contacts/1'] = contactPage
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('region', { name: 'Details' })).toBeInTheDocument()
})

it('edits a record from its own page, and shows the change', async () => {
  const backend = withContactPage()
  backend.replies['PATCH /contacts/1'] = aContact({ job_title: 'Head buyer' })
  const { user } = showApp('/contacts/1')
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit contact' })
  const job = within(dialog).getByRole('textbox', { name: 'Job title' })
  await user.clear(job)
  await user.type(job, 'Head buyer')
  backend.replies['GET /contacts/1'] = { ...contactPage, job_title: 'Head buyer' }
  await user.click(within(dialog).getByRole('button', { name: 'Save contact' }))
  expect(await screen.findByText('Maria Lopez saved.')).toBeInTheDocument()
  expect(await screen.findByText('Head buyer')).toBeInTheDocument()
  expect(backend.sent).toContainEqual({ method: 'PATCH', path: '/contacts/1', body: { job_title: 'Head buyer' } })
})

it('deletes a record from its page without asking about half-typed text, and cannot go back to it', async () => {
  const backend = withContactPage()
  const { user, router } = showApp('/contacts')
  await act(() => router.navigate('/contacts/1'))
  await user.type(await screen.findByRole('textbox', { name: /^What happened/ }), 'Half a note')
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  const confirm = await screen.findByRole('button', { name: 'Delete contact' })
  await waitFor(() => expect(confirm).toBeEnabled())
  await user.click(confirm)
  await waitFor(() => expect(router.state.location.pathname).toBe('/contacts'))
  expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument()
  expect(backend.sent.map(({ method, path }) => `${method} ${path}`)).toContain('DELETE /contacts/1')
  await act(() => router.navigate(-1))
  expect(router.state.location.pathname).toBe('/contacts')
})

it('stays on the page when the delete is cancelled', async () => {
  const backend = withContactPage()
  const { user, router } = showApp('/contacts/1')
  await user.click(await screen.findByRole('button', { name: 'Delete' }))
  await user.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/contacts/1')
  expect(backend.sent.filter(({ method }) => method === 'DELETE')).toHaveLength(0)
})

it('adds a deal from a contact page with them already as main contact', async () => {
  withContactPage()
  const { user } = showApp('/contacts/1')
  await user.click(await screen.findByRole('button', { name: 'Add deal' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
  expect(within(dialog).getByRole('combobox', { name: 'Main contact' })).toHaveValue('Maria Lopez')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('adds a contact from an organization page already linked to it', async () => {
  fakeBackend({ 'GET /organizations/1': organizationPage, 'GET /organizations': [anOrganization()] })
  const { user } = showApp('/organizations/1')
  await user.click(await screen.findByRole('button', { name: 'Add contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add contact' })
  expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveValue('Harbor Foods')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it.each([
  ['Sam Reed', 'Jo Park', 'Added by Sam Reed. Last changed by Jo Park.'],
  ['Sam Reed', null, 'Added by Sam Reed.'],
  [null, 'Jo Park', 'Last changed by Jo Park.'],
])('says who added a record and who last changed it: %s, %s', async (added_by, changed_by, line) => {
  fakeBackend({ 'GET /organizations/1': { ...organizationPage, added_by, changed_by } })
  showApp('/organizations/1')
  expect(await screen.findByText(line)).toBeInTheDocument()
})

it('names nobody on a sample record', async () => {
  fakeBackend({ 'GET /organizations/1': organizationPage })
  showApp('/organizations/1')
  await screen.findByRole('heading', { level: 1, name: 'Harbor Foods' })
  expect(screen.queryByText(/Added by|Last changed by/)).not.toBeInTheDocument()
})
