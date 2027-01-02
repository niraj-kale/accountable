import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aContact, anOrganization, failure, fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const organizations = [
  anOrganization({ id: 1, name: 'Harbor Foods', industry: 'Food' }),
  anOrganization({ id: 2, name: 'Acme', industry: 'Tools' }),
  anOrganization({ id: 3, name: 'Acme', industry: null, website: 'acme.example' }),
  anOrganization({ id: 4, name: 'Café Bleu', industry: null, website: null }),
]

async function addContact() {
  const backend = fakeBackend({
    'GET /contacts': [],
    'GET /organizations': organizations,
    'POST /contacts': aContact(),
  })
  const view = showApp('/contacts')
  await view.user.click(await screen.findByRole('button', { name: 'Add contact' }))
  await view.user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'Sam Reed')
  await waitFor(() => expect(backend.sent.map(({ path }) => path)).toContain('/organizations'))
  return { ...view, backend }
}

type Backend = ReturnType<typeof fakeBackend>

const box = () => screen.getByRole('combobox', { name: 'Organization' })
const options = () => screen.queryAllByRole('option').map((option) => option.textContent)
const posted = (backend: Backend) => backend.sent.filter(({ method }) => method === 'POST').map(({ body }) => body)
const save = () =>
  within(screen.getByRole('dialog', { name: 'Add contact' })).getByRole('button', { name: 'Add contact' })

it('finds a record by part of its name, and saves the one chosen', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'bor')
  expect(options()).toEqual(['Harbor FoodsFood', 'Add "bor"'])
  await user.click(screen.getByRole('option', { name: /Harbor Foods/ }))
  expect(box()).toHaveValue('Harbor Foods')
  await user.click(save())
  await waitFor(() => expect(posted(backend)).toMatchObject([{ name: 'Sam Reed', organization_id: 1 }]))
})

it('tells two records with the same name apart by a second detail', async () => {
  const { user } = await addContact()
  await user.type(box(), 'acme')
  expect(options()).toEqual(['AcmeTools', 'Acmeacme.example', 'Add "acme"'])
})

it('ignores accents while searching', async () => {
  const { user } = await addContact()
  await user.type(box(), 'cafe')
  expect(options()).toEqual(['Café Bleu', 'Add "cafe"'])
})

it('chooses with the arrow keys and Enter', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'acme')
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  expect(box()).toHaveValue('Acme')
  expect(posted(backend)).toEqual([])
  await user.click(save())
  await waitFor(() => expect(posted(backend)).toMatchObject([{ organization_id: 3 }]))
})

it('takes a whole name typed and moved on from as that record', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'harbor foods')
  await user.tab()
  expect(box()).toHaveValue('Harbor Foods')
  await user.click(save())
  await waitFor(() => expect(posted(backend)).toMatchObject([{ organization_id: 1 }]))
})

it('Enter after a whole name chooses it, and a second Enter saves', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'harbor foods{Enter}')
  expect(box()).toHaveValue('Harbor Foods')
  expect(posted(backend)).toEqual([])
  await user.keyboard('{Enter}')
  await waitFor(() => expect(posted(backend)).toMatchObject([{ organization_id: 1 }]))
})

it.each(['Acm', 'Acme'])('does not guess which record "%s" means, and says to choose', async (text) => {
  const { user, backend } = await addContact()
  await user.type(box(), text)
  await user.tab()
  await user.click(save())
  expect(await screen.findByText('Choose a name from the list, or choose Add to create it.')).toBeInTheDocument()
  expect(box()).toBeInvalid()
  expect(box()).toHaveValue(text)
  expect(posted(backend)).toEqual([])
})

it('adds a new name along with the form', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'Nova Labs')
  await user.click(screen.getByRole('option', { name: 'Add "Nova Labs"' }))
  expect(screen.getByText('Nova Labs will be added when you save.')).toBeInTheDocument()
  expect(posted(backend)).toEqual([])
  await user.click(save())
  await waitFor(() => expect(posted(backend)).toMatchObject([{ new_organization: 'Nova Labs' }]))
  expect(posted(backend)[0]).not.toHaveProperty('organization_id')
})

it('creates nothing when the form with a new name is cancelled', async () => {
  const { user, backend } = await addContact()
  await user.type(box(), 'Nova Labs')
  await user.click(screen.getByRole('option', { name: 'Add "Nova Labs"' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(posted(backend)).toEqual([])
})

it('shows a message from saving beside the box it belongs to', async () => {
  const { user, backend } = await addContact()
  backend.replies['POST /contacts'] = failure(422, 'Check the highlighted fields.', {
    new_organization: 'Use 200 characters or fewer.',
  })
  await user.type(box(), 'Nova Labs')
  await user.click(screen.getByRole('option', { name: 'Add "Nova Labs"' }))
  await user.click(save())
  await waitFor(() => expect(box()).toHaveAccessibleDescription('Use 200 characters or fewer.'))
  expect(box()).toHaveValue('Nova Labs')
})

it('shows every record again once one is chosen', async () => {
  const { user } = await addContact()
  await user.type(box(), 'harb')
  await user.click(screen.getByRole('option', { name: /Harbor Foods/ }))
  await user.click(box())
  await user.keyboard('{ArrowDown}')
  expect(options()).toEqual(['AcmeTools', 'Acmeacme.example', 'Café Bleu', 'Harbor FoodsFood'])
})

it('unlinks the record when its name is cleared', async () => {
  const backend = fakeBackend({
    'GET /contacts': [aContact()],
    'GET /organizations': organizations,
    'PATCH /contacts/1': aContact({ organization_id: null, organization_name: null }),
  })
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Edit Maria Lopez' }))
  await user.clear(await screen.findByRole('combobox', { name: 'Organization' }))
  await user.tab()
  await user.click(screen.getByRole('button', { name: 'Save contact' }))
  await waitFor(() =>
    expect(backend.sent).toContainEqual({ method: 'PATCH', path: '/contacts/1', body: { organization_id: null } }),
  )
})

it('choosing a main contact fills in an empty organization with theirs', async () => {
  fakeBackend({ 'GET /deals': [], 'GET /contacts': [aContact()], 'GET /organizations': organizations })
  const { user } = showApp('/deals')
  await user.click(await screen.findByRole('button', { name: 'Add deal' }))
  await user.type(await screen.findByRole('combobox', { name: 'Main contact' }), 'Maria')
  await user.click(await screen.findByRole('option', { name: /Maria Lopez/ }))
  expect(box()).toHaveValue('Harbor Foods')
})

// As when the records haven't loaded yet, which leaves nothing to list until something is typed.
it('opens the list for a name pasted in when there was nothing to list before', async () => {
  fakeBackend({ 'GET /contacts': [], 'GET /organizations': [] })
  const { user } = showApp('/contacts')
  await user.click(await screen.findByRole('button', { name: 'Add contact' }))
  await user.click(await screen.findByRole('combobox', { name: 'Organization' }))
  await user.paste('Nova Labs')
  expect(options()).toEqual(['Add "Nova Labs"'])
})
