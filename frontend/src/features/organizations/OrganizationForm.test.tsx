import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { anOrganization, failure, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')
const textbox = (name: RegExp) => within(screen.getByRole('dialog')).getByRole('textbox', { name })

async function openAdd(replies: Record<string, unknown> = {}) {
  const fake = fakeBackend({
    'GET /organizations': [anOrganization()],
    'POST /organizations': anOrganization({ id: 2, name: 'Quayside Events' }),
    ...replies,
  })
  const app = showApp('/organizations')
  await app.user.click(await screen.findByRole('button', { name: 'Add organization' }))
  return { ...app, ...fake }
}

it('sends the name, website, industry and notes', async () => {
  const { user, sent } = await openAdd()
  await user.type(textbox(/^Name/), 'Quayside Events')
  await user.type(textbox(/^Website/), 'quayside.example')
  await user.type(textbox(/^Industry/), 'Events')
  await user.type(textbox(/^Notes/), 'Met at the fair.{Enter}Call in May.')
  await user.click(screen.getByRole('button', { name: 'Add organization' }))
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toEqual({
    name: 'Quayside Events',
    website: 'quayside.example',
    industry: 'Events',
    notes: 'Met at the fair.\nCall in May.',
  })
})

it('saves from the notes with Ctrl and Enter', async () => {
  const { user, sent } = await openAdd()
  await user.type(textbox(/^Name/), 'Quayside Events')
  await user.type(textbox(/^Notes/), 'Met at the fair.{Control>}{Enter}{/Control}')
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toMatchObject({ notes: 'Met at the fair.' })
})

it('shows a problem beside its field and keeps what was typed', async () => {
  const { user } = await openAdd({
    'POST /organizations': failure(422, 'Check the highlighted fields.', { website: 'Enter a website.' }),
  })
  await user.type(textbox(/^Name/), 'Quayside Events')
  await user.type(textbox(/^Website/), 'nonsense{Enter}')
  await waitFor(() => expect(textbox(/^Website/)).toHaveAccessibleDescription('Enter a website.'))
  expect(textbox(/^Website/)).toHaveValue('nonsense')
  expect(textbox(/^Website/)).toHaveFocus()
})

it('says why it was not saved, and keeps what was typed', async () => {
  const { user } = await openAdd({ 'POST /organizations': failure(500, 'Something went wrong in Accountable.') })
  await user.type(textbox(/^Name/), 'Quayside Events{Enter}')
  expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
    'Something went wrong in Accountable.',
  )
  expect(textbox(/^Name/)).toHaveValue('Quayside Events')
})

it('asks before losing what was typed when Escape is pressed', async () => {
  const { user, sent } = await openAdd()
  await user.type(textbox(/^Name/), 'Quayside')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(textbox(/^Name/)).toHaveValue('Quayside')
  expect(savesSent(sent)).toEqual([])
})

it('shows blank boxes for what an organization never had, and does not count them as changes', async () => {
  const bare = anOrganization({ website: null, industry: null, notes: null })
  const { sent } = fakeBackend({ 'GET /organizations': [bare], 'PATCH /organizations/1': bare })
  const { user } = showApp('/organizations')
  await user.click(await screen.findByRole('button', { name: 'Edit Harbor Foods' }))
  for (const name of [/^Website/, /^Industry/, /^Notes/]) expect(textbox(name)).toHaveValue('')
  await user.click(screen.getByRole('button', { name: 'Save organization' }))
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toEqual({})
})
