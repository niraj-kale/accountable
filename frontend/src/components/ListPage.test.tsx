import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, anOrganization, failure, fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const affected = { contacts: 0, deals: 2, entries: 5, open_follow_ups: 1 }

const withOneContact = () =>
  fakeBackend({
    'GET /contacts': [aContact()],
    'GET /organizations': [anOrganization()],
    'GET /contacts/1/delete-preview': affected,
    'DELETE /contacts/1': null,
  })

const deletesSent = (sent: { method: string }[]) => sent.filter(({ method }) => method === 'DELETE')

it('with no records, says what will appear and offers to add the first', async () => {
  fakeBackend({ 'GET /organizations': [] })
  const { user } = showApp('/organizations')
  expect(await screen.findByRole('heading', { name: 'No organizations yet' })).toBeInTheDocument()
  expect(screen.getByText('Add the companies you sell to, then link their contacts and deals.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add organization' }))
  expect(await screen.findByRole('dialog', { name: 'Add organization' })).toBeInTheDocument()
})

it('names the browser tab after the table', async () => {
  fakeBackend({ 'GET /contacts': [] })
  showApp('/contacts')
  await waitFor(() => expect(document.title).toBe('Contacts | Accountable'))
})

it.each([
  ['All', 'Lead'],
  ['Customer', 'Customer'],
])('a contact added with the %s filter on starts as %s', async (filter, status) => {
  withOneContact()
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('radio', { name: new RegExp(`^${filter}`) }))
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add contact' })
  expect(within(dialog).getByRole('combobox', { name: 'Status' })).toHaveValue(status)
})

it('edits a record from the table, sending only what changed', async () => {
  const backend = fakeBackend({
    'GET /organizations': [anOrganization()],
    'PATCH /organizations/1': anOrganization({ industry: 'Grocery' }),
  })
  const { user } = showApp('/organizations')
  await user.click(await screen.findByRole('button', { name: 'Edit Harbor Foods' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
  const industry = within(dialog).getByRole('textbox', { name: 'Industry' })
  expect(industry).toHaveValue('Food')
  await user.clear(industry)
  await user.type(industry, 'Grocery')
  backend.replies['GET /organizations'] = [anOrganization({ industry: 'Grocery' })]
  await user.click(within(dialog).getByRole('button', { name: 'Save organization' }))
  expect(await screen.findByText('Harbor Foods saved.')).toBeInTheDocument()
  expect(await screen.findByRole('cell', { name: 'Grocery' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(backend.sent).toContainEqual({ method: 'PATCH', path: '/organizations/1', body: { industry: 'Grocery' } })
})

it('says exactly what deleting will do, then deletes', async () => {
  const backend = withOneContact()
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Delete Maria Lopez' }))
  const question = await screen.findByRole('alertdialog', { name: 'Delete Maria Lopez?' })
  expect(
    await within(question).findByText(
      '2 linked deals will stay, without a main contact. 5 timeline entries will be deleted, including 1 open follow-up.',
    ),
  ).toBeInTheDocument()
  expect(deletesSent(backend.sent)).toHaveLength(0)
  backend.replies['GET /contacts'] = []
  await user.click(within(question).getByRole('button', { name: 'Delete contact' }))
  expect(await screen.findByText('Maria Lopez deleted.')).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: 'No contacts yet' })).toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(deletesSent(backend.sent)).toEqual([{ method: 'DELETE', path: '/contacts/1', body: undefined }])
})

it('deletes nothing when the question is cancelled', async () => {
  const backend = withOneContact()
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Delete Maria Lopez' }))
  await user.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Maria Lopez' })).toBeInTheDocument()
  expect(deletesSent(backend.sent)).toHaveLength(0)
})

it('says why a delete failed, and lets it be tried again', async () => {
  const backend = withOneContact()
  backend.replies['DELETE /contacts/1'] = failure(409, 'This changed a moment ago. Try again.')
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Delete Maria Lopez' }))
  const confirm = await screen.findByRole('button', { name: 'Delete contact' })
  await waitFor(() => expect(confirm).toBeEnabled())
  await user.click(confirm)
  expect(await screen.findByRole('alert')).toHaveTextContent('This changed a moment ago. Try again.')
  expect(confirm).toBeEnabled()
  expect(screen.getByRole('alertdialog', { name: 'Delete Maria Lopez?' })).toBeInTheDocument()
})

it("won't delete when it can't say what would happen", async () => {
  fakeBackend({ 'GET /contacts': [aContact()] })
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Delete Maria Lopez' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("That record doesn't exist.")
  expect(screen.getByRole('button', { name: 'Delete contact' })).toBeDisabled()
})

it('a table that cannot load says why, and loads when tried again', async () => {
  const backend = fakeBackend({ 'GET /contacts': failure(500, 'Something went wrong in Accountable.') })
  const { user } = showApp('/contacts')
  expect(await screen.findByRole('heading', { name: "This page didn't load" })).toBeInTheDocument()
  expect(screen.getByText('Something went wrong in Accountable.')).toBeInTheDocument()
  backend.replies['GET /contacts'] = [aContact()]
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('link', { name: 'Maria Lopez' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: "This page didn't load" })).not.toBeInTheDocument()
})
