import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, anOrganization, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const ORGANIZATIONS = [
  anOrganization(),
  anOrganization({ id: 2, name: 'Wren & Co', industry: null, website: 'https://wren.example' }),
  anOrganization({ id: 3, name: 'Alder', industry: 'Timber' }),
  anOrganization({ id: 4, name: 'Alder', industry: 'Printing' }),
]

const organization = () => within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Organization' })
const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')
const options = () => screen.getAllByRole('option').map((option) => option.textContent)

/** The picker, in the form for adding a contact, with their name filled in. */
async function showPicker(organizations = ORGANIZATIONS) {
  const fake = fakeBackend({
    'GET /contacts': [aContact()],
    'GET /organizations': organizations,
    'POST /contacts': aContact({ id: 2, name: 'Sofia Marino' }),
  })
  const app = showApp('/contacts')
  await app.user.click(await screen.findByRole('button', { name: 'Add contact' }))
  await app.user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Sofia Marino')
  return { ...app, ...fake }
}

const save = () => screen.getByRole('button', { name: 'Add contact' })

it('tells apart organizations with the same name by a second detail', async () => {
  const { user } = await showPicker()
  await user.type(organization(), 'ald')
  await screen.findByRole('listbox')
  expect(options()).toHaveLength(3)
  expect(screen.getByRole('option', { name: /Alder.*Timber/ })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: /Alder.*Printing/ })).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Add "ald"' })).toBeInTheDocument()
})

it('shows the website when there is no industry', async () => {
  const { user } = await showPicker()
  await user.type(organization(), 'wren')
  expect(await screen.findByRole('option', { name: /Wren & Co.*wren\.example/ })).toBeInTheDocument()
})

it('chooses the organization picked from the list', async () => {
  const { user, sent } = await showPicker()
  await user.type(organization(), 'ald')
  await user.click(await screen.findByRole('option', { name: /Printing/ }))
  expect(organization()).toHaveValue('Alder')
  await user.click(save())
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toMatchObject({ organization_id: 4 })
})

it('chooses the record whose whole name was typed, on moving on', async () => {
  const { user, sent } = await showPicker()
  await user.type(organization(), 'wren & co')
  await user.tab()
  await waitFor(() => expect(organization()).toHaveValue('Wren & Co'))
  await user.click(save())
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toMatchObject({ organization_id: 2 })
})

it('does not guess between two with the same name', async () => {
  const { user, sent } = await showPicker()
  await user.type(organization(), 'Alder')
  await user.tab()
  await user.click(save())
  await waitFor(() =>
    expect(organization()).toHaveAccessibleDescription('Choose a name from the list, or choose Add to create it.'),
  )
  expect(savesSent(sent)).toEqual([])
})

it('offers to add the first organization, which is created only when the form is saved', async () => {
  const { user, sent } = await showPicker([])
  await user.type(organization(), '  Quayside Events ')
  await user.click(await screen.findByRole('option', { name: 'Add "Quayside Events"' }))
  expect(screen.getByText('Quayside Events will be added when you save.')).toBeInTheDocument()
  expect(savesSent(sent)).toEqual([])
  await user.click(save())
  await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
  expect(savesSent(sent)[0]!.body).toMatchObject({ new_organization: 'Quayside Events' })
})
