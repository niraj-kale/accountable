import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Entry } from '../../api/types'
import { aContact, aDeal, failure, fakeBackend, showApp } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const anEntry = (changes: Partial<Entry> = {}): Entry => ({
  kind: 'activity',
  id: 1,
  on: '2026-10-01',
  type: 'Call',
  description: 'Talked about the renewal',
  follow_up_on: null,
  next_step: null,
  done: false,
  overdue: false,
  from_stage: null,
  to_stage: null,
  deal_id: null,
  deal_name: null,
  added_by: null,
  ...changes,
})

const aStageChange = anEntry({
  kind: 'stage',
  id: 1,
  type: null,
  description: null,
  from_stage: 'Proposal',
  to_stage: 'Negotiation',
  deal_id: 3,
  deal_name: 'Fleet renewal',
})

const overdueCall = anEntry({ follow_up_on: '2026-10-08', next_step: 'Send the quote', overdue: true })

async function open(entries: unknown, replies: Record<string, unknown> = {}) {
  const backend = fakeBackend({
    'GET /contacts/1': { ...aContact(), deals: [] },
    'GET /contacts/1/timeline': entries,
    ...replies,
  })
  const view = showApp('/contacts/1')
  await screen.findByRole('region', { name: 'Timeline' })
  return { ...view, backend }
}

const timeline = () => within(screen.getByRole('region', { name: 'Timeline' }))
const followUp = () => timeline().getByRole('checkbox', { name: /Follow up/ })
const changes = (sent: { method: string }[]) => sent.filter(({ method }) => method !== 'GET')

it('says what will appear when nothing has happened', async () => {
  await open([])
  expect(
    await screen.findByText('Nothing yet. Calls, notes, emails and changes of stage will appear here.'),
  ).toBeInTheDocument()
})

it('says why the timeline could not load', async () => {
  await open(failure(500, 'Something went wrong in Accountable.'))
  expect(await timeline().findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
})

it('lists activities and changes of stage, each with its date', async () => {
  await open([anEntry({ id: 2, on: '2026-10-05', type: 'Email', description: 'Sent the brochure' }), aStageChange])
  expect(await timeline().findByText('Sent the brochure')).toBeInTheDocument()
  const [email, change] = timeline().getAllByRole('listitem')
  expect(email).toHaveTextContent('Oct 5, 2026')
  expect(email).toHaveTextContent('Email')
  expect(change).toHaveTextContent('Oct 1, 2026')
  expect(change).toHaveTextContent('Moved from Proposal to Negotiation')
  expect(within(change!).getByRole('link', { name: 'Fleet renewal' })).toHaveAttribute('href', '/deals/3')
})

it('offers no way to edit or delete a change of stage', async () => {
  await open([aStageChange])
  await timeline().findByRole('listitem')
  expect(timeline().queryByRole('button')).not.toBeInTheDocument()
  expect(timeline().queryByRole('checkbox')).not.toBeInTheDocument()
})

it('marks a follow-up as overdue until it is done', async () => {
  const { user, backend } = await open([overdueCall], { 'PATCH /activities/1': {} })
  expect(await timeline().findByText('Overdue')).toBeInTheDocument()
  expect(followUp()).not.toBeChecked()
  expect(followUp()).toHaveAccessibleName(/Oct 8, 2026.*Send the quote/)

  backend.replies['GET /contacts/1/timeline'] = [{ ...overdueCall, done: true, overdue: false }]
  await user.click(followUp())
  await waitFor(() => expect(followUp()).toBeChecked())
  expect(timeline().getByText('Done')).toBeInTheDocument()
  expect(timeline().queryByText('Overdue')).not.toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([{ method: 'PATCH', path: '/activities/1', body: { done: true } }])
})

it('marks a done follow-up as not done', async () => {
  const done = anEntry({ follow_up_on: '2026-10-20', done: true })
  const { user, backend } = await open([done], { 'PATCH /activities/1': {} })
  expect(await timeline().findByText('Done')).toBeInTheDocument()
  backend.replies['GET /contacts/1/timeline'] = [{ ...done, done: false }]
  await user.click(followUp())
  await waitFor(() => expect(followUp()).not.toBeChecked())
  expect(timeline().queryByText('Done')).not.toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([{ method: 'PATCH', path: '/activities/1', body: { done: false } }])
})

it('puts a follow-up back, and says why, when it cannot be marked done', async () => {
  const { user } = await open([overdueCall], {
    'PATCH /activities/1': failure(409, 'This follow-up changed a moment ago.'),
  })
  await user.click(await timeline().findByRole('checkbox', { name: /Follow up/ }))
  expect(await screen.findByText('This follow-up changed a moment ago.')).toBeInTheDocument()
  await waitFor(() => expect(followUp()).not.toBeChecked())
  expect(timeline().getByText('Overdue')).toBeInTheDocument()
})

it('edits an activity, sending only what changed', async () => {
  const { user, backend } = await open([overdueCall], { 'PATCH /activities/1': overdueCall })
  await user.click(await timeline().findByRole('button', { name: 'Edit call' }))
  const dialog = await screen.findByRole('dialog', { name: 'Edit call' })
  const what = within(dialog).getByRole('textbox', { name: /^What happened/ })
  expect(what).toHaveValue('Talked about the renewal')
  expect(within(dialog).getByRole('textbox', { name: 'Next step' })).toHaveValue('Send the quote')
  await user.clear(what)
  await user.type(what, 'Agreed the price')
  await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Call saved.')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([
    { method: 'PATCH', path: '/activities/1', body: { description: 'Agreed the price' } },
  ])
})

it('closes the edit form without saving when cancelled', async () => {
  const { user, backend } = await open([anEntry({ type: 'Note' })])
  await user.click(await timeline().findByRole('button', { name: 'Edit note' }))
  await user.click(
    within(await screen.findByRole('dialog', { name: 'Edit note' })).getByRole('button', { name: 'Cancel' }),
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([])
})

const openFollowUpWarning = 'Its open follow-up will be deleted too.'

it('asks before deleting, and says an open follow-up goes too', async () => {
  const { user, backend } = await open([overdueCall], { 'DELETE /activities/1': null })
  await user.click(await timeline().findByRole('button', { name: 'Delete call' }))
  const question = within(await screen.findByRole('alertdialog', { name: 'Delete this call?' }))
  expect(question.getByText('Talked about the renewal')).toBeInTheDocument()
  expect(question.getByText(openFollowUpWarning)).toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([])
  backend.replies['GET /contacts/1/timeline'] = []
  await user.click(question.getByRole('button', { name: 'Delete call' }))
  expect(await screen.findByText('Call deleted.')).toBeInTheDocument()
  expect(await screen.findByText(/^Nothing yet/)).toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([{ method: 'DELETE', path: '/activities/1', body: undefined }])
})

it.each([
  ['there is no follow-up', anEntry()],
  ['the follow-up is done', anEntry({ follow_up_on: '2026-10-08', done: true })],
])('says nothing about a follow-up when %s, and deletes nothing if cancelled', async (_, entry) => {
  const { user, backend } = await open([entry])
  await user.click(await timeline().findByRole('button', { name: 'Delete call' }))
  const question = within(await screen.findByRole('alertdialog'))
  expect(question.queryByText(openFollowUpWarning)).not.toBeInTheDocument()
  await user.click(question.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(changes(backend.sent)).toEqual([])
})

it('says why an activity could not be deleted', async () => {
  const { user } = await open([anEntry()], { 'DELETE /activities/1': failure(404, 'That activity has gone.') })
  await user.click(await timeline().findByRole('button', { name: 'Delete call' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete call' }))
  expect(await screen.findByText('That activity has gone.')).toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

it("logs an activity on a deal from the deal's page", async () => {
  const backend = fakeBackend({
    'GET /deals/1': aDeal(),
    'GET /deals/1/timeline': [],
    'POST /activities': anEntry({ type: 'Note' }),
  })
  const { user } = showApp('/deals/1')
  await user.click(await screen.findByRole('radio', { name: 'Note' }))
  await user.type(screen.getByRole('textbox', { name: /^What happened/ }), 'Sent terms')
  await user.click(screen.getByRole('button', { name: 'Log note' }))
  expect(await screen.findByText('Note logged.')).toBeInTheDocument()
  expect(changes(backend.sent)).toMatchObject([{ body: { deal_id: 1, type: 'Note', description: 'Sent terms' } }])
})

it("logs an activity on a contact from the contact's page", async () => {
  const { user, backend } = await open([], { 'POST /activities': anEntry() })
  await user.type(screen.getByRole('textbox', { name: /^What happened/ }), 'Said hello')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  expect(await screen.findByText('Call logged.')).toBeInTheDocument()
  expect(changes(backend.sent)).toMatchObject([{ body: { contact_id: 1, description: 'Said hello' } }])
})

it('shows who made each entry, stage changes included', async () => {
  await open([anEntry({ added_by: 'Sam Reed' }), { ...aStageChange, added_by: 'jo@example.com' }])
  const [call, move] = await timeline().findAllByRole('listitem')
  expect(call).toHaveTextContent('by Sam Reed')
  expect(move).toHaveTextContent('by jo@example.com')
})

it('names nobody on a sample entry', async () => {
  await open([anEntry()])
  expect(await timeline().findByRole('listitem')).not.toHaveTextContent(/\bby\b/)
})
