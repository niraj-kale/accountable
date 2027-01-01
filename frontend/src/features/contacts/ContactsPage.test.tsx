import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, failure, fakeBackend, showApp } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const MARIA = aContact({ status: 'Customer' })
const ALICE = aContact({
  id: 2,
  name: 'Alice Wren',
  email: 'alice@wren.example',
  phone: '555 0222',
  job_title: 'Director',
  organization_id: 2,
  organization_name: 'Wren & Co',
  status: 'Lead',
  last_activity: '2026-09-02',
})
const BEN = aContact({
  id: 3,
  name: 'Ben Okafor',
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: 'Qualified',
  last_activity: null,
})

const bodyRows = () => screen.getAllByRole('row').slice(1)
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .slice(0, -1)
    .map((cell) => cell.textContent)
const names = () => bodyRows().map((row) => cells(row)[0])

async function showContacts(replies: Record<string, unknown> = {}) {
  const fake = fakeBackend({ 'GET /contacts': [MARIA, ALICE, BEN], 'GET /organizations': [], ...replies })
  const app = showApp('/contacts')
  await screen.findByRole('table')
  return { ...app, ...fake }
}

it('lists each contact with their details and last activity', async () => {
  await showContacts()
  expect(
    screen
      .getAllByRole('columnheader')
      .slice(0, -1)
      .map((c) => c.textContent),
  ).toEqual(['Name', 'Status', 'Organization', 'Job title', 'Email', 'Phone', 'Last activity'])
  expect(names()).toEqual(['Alice Wren', 'Ben Okafor', 'Maria Lopez'])
  expect(cells(bodyRows()[2]!)).toEqual([
    'Maria Lopez',
    'Customer',
    'Harbor Foods',
    'Buyer',
    'maria@harborfoods.example',
    '555 0100',
    'Oct 1, 2026',
  ])
  expect(cells(bodyRows()[1]!)).toEqual(['Ben Okafor', 'Qualified', '', '', '', '', ''])
})

it('sorts statuses as Lead, Qualified, Customer', async () => {
  const { user } = await showContacts()
  await user.click(screen.getByRole('button', { name: 'Status' }))
  expect(names()).toEqual(['Alice Wren', 'Ben Okafor', 'Maria Lopez'])
  await user.click(screen.getByRole('button', { name: 'Status' }))
  expect(names()).toEqual(['Maria Lopez', 'Ben Okafor', 'Alice Wren'])
})

it('keeps contacts with no last activity at the bottom', async () => {
  const { user } = await showContacts()
  await user.click(screen.getByRole('button', { name: 'Last activity' }))
  expect(names()).toEqual(['Alice Wren', 'Maria Lopez', 'Ben Okafor'])
  await user.click(screen.getByRole('button', { name: 'Last activity' }))
  expect(names()).toEqual(['Maria Lopez', 'Alice Wren', 'Ben Okafor'])
})

it.each([
  ['name', 'okafor', 'Ben Okafor'],
  ['organization', 'wren & co', 'Alice Wren'],
  ['job title', 'buyer', 'Maria Lopez'],
  ['email', 'alice@', 'Alice Wren'],
  ['phone', '0100', 'Maria Lopez'],
])('searches by %s', async (_, typed, found) => {
  const { user } = await showContacts()
  await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), typed)
  expect(names()).toEqual([found])
})

it('filters by status, with a count beside each', async () => {
  const { user } = await showContacts()
  for (const name of ['All 3', 'Lead 1', 'Qualified 1', 'Customer 1']) {
    const [status, count] = name.split(' ')
    expect(screen.getByRole('radio', { name: new RegExp(`^${status}\\s*${count}$`) })).toBeInTheDocument()
  }
  await user.click(screen.getByRole('radio', { name: /^Lead/ }))
  expect(names()).toEqual(['Alice Wren'])
  await user.click(screen.getByRole('radio', { name: /^Qualified/ }))
  expect(names()).toEqual(['Ben Okafor'])
})

it("opens a contact's page when their name is clicked", async () => {
  const { user, router } = await showContacts({
    'GET /contacts/1': { ...MARIA, deals: [] },
    'GET /contacts/1/timeline': [],
  })
  await user.click(screen.getByRole('link', { name: 'Maria Lopez' }))
  expect(await screen.findByRole('heading', { level: 1, name: /^Maria Lopez/ })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/contacts/1')
})

it('says what will appear when there are no contacts, and offers to add one', async () => {
  fakeBackend({ 'GET /contacts': [], 'GET /organizations': [] })
  const { user } = showApp('/contacts')
  expect(await screen.findByRole('heading', { name: 'No contacts yet' })).toBeInTheDocument()
  expect(screen.getByText('Add the people you deal with, starting with your next call.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add contact' }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

it('says why the contacts did not load, and tries again', async () => {
  const fake = fakeBackend({ 'GET /contacts': failure(500, 'Something went wrong in Accountable.') })
  const { user } = showApp('/contacts')
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
  fake.replies['GET /contacts'] = [MARIA]
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('link', { name: 'Maria Lopez' })).toBeInTheDocument()
})

const PREVIEW = { contacts: 0, deals: 2, entries: 5, open_follow_ups: 1 }

it('says exactly what deleting a contact will do, then deletes them', async () => {
  const { user, sent, replies } = await showContacts({
    'GET /contacts/1/delete-preview': PREVIEW,
    'DELETE /contacts/1': null,
  })
  await user.click(screen.getByRole('button', { name: 'Delete Maria Lopez' }))
  const question = screen.getByRole('alertdialog', { name: 'Delete Maria Lopez?' })
  expect(
    await within(question).findByText(
      '2 linked deals will stay, without a main contact. 5 timeline entries will be deleted, including 1 open follow-up.',
    ),
  ).toBeInTheDocument()

  replies['GET /contacts'] = [ALICE, BEN]
  await user.click(within(question).getByRole('button', { name: 'Delete contact' }))
  expect(await screen.findByText('Maria Lopez deleted.')).toBeInTheDocument()
  expect(sent).toContainEqual({ method: 'DELETE', path: '/contacts/1', body: undefined })
  await waitFor(() => expect(names()).toEqual(['Alice Wren', 'Ben Okafor']))
})

it('deletes nothing when the question is cancelled', async () => {
  const { user, sent } = await showContacts({ 'GET /contacts/1/delete-preview': PREVIEW })
  await user.click(screen.getByRole('button', { name: 'Delete Maria Lopez' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(sent.map((r) => r.method)).not.toContain('DELETE')
})
