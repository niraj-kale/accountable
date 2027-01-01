import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aContact, anOrganization, failure, fakeBackend, showApp, type Sent } from '../../test-utils'

afterEach(() => vi.unstubAllGlobals())

const ORGANIZATIONS = [anOrganization(), anOrganization({ id: 2, name: 'Wren & Co', industry: 'Design' })]
const NOTHING_BUT_A_NAME = aContact({
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: 'Lead',
  last_activity: null,
})

const dialog = () => screen.getByRole('dialog')
const textbox = (name: RegExp) => within(dialog()).getByRole('textbox', { name })
const organization = () => within(dialog()).getByRole('combobox', { name: 'Organization' })
const status = () => within(dialog()).getByRole('combobox', { name: 'Status' })
const saveWith = (name: string) => within(dialog()).getByRole('button', { name })
const savesSent = (sent: Sent[]) => sent.filter(({ method }) => method !== 'GET')

function backend(replies: Record<string, unknown> = {}) {
  return fakeBackend({
    'GET /contacts': [aContact()],
    'GET /organizations': ORGANIZATIONS,
    'POST /contacts': aContact({ id: 2, name: 'Sofia Marino' }),
    'PATCH /contacts/1': aContact(),
    ...replies,
  })
}

async function openAdd(address = '/contacts') {
  const app = showApp(address)
  await app.user.click(await screen.findByRole('button', { name: 'Add contact' }))
  return app
}

async function openEdit(contact = aContact()) {
  const fake = backend({ 'GET /contacts': [contact] })
  const app = showApp('/contacts')
  await app.user.click(await screen.findByRole('button', { name: `Edit ${contact.name}` }))
  return { ...app, ...fake }
}

describe('adding a contact', () => {
  it('starts blank, as a lead, with the name ready to type in', async () => {
    backend()
    await openAdd()
    expect(within(dialog()).getByRole('heading', { name: 'Add contact' })).toBeInTheDocument()
    expect(textbox(/^Name/)).toHaveFocus()
    for (const name of [/^Name/, /^Job title/, /^Email/, /^Phone/]) expect(textbox(name)).toHaveValue('')
    expect(organization()).toHaveValue('')
    expect(status()).toHaveValue('Lead')
  })

  it('saves on Enter, says so and loads the contacts again', async () => {
    const { sent } = backend()
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia Marino{Enter}')
    expect(await screen.findByText('Sofia Marino added.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(savesSent(sent)).toEqual([
      {
        method: 'POST',
        path: '/contacts',
        body: { name: 'Sofia Marino', organization_id: null, job_title: '', email: '', phone: '', status: 'Lead' },
      },
    ])
    await waitFor(() => expect(sent.filter((r) => r.method === 'GET' && r.path === '/contacts')).toHaveLength(2))
  })

  it('sends everything that was filled in', async () => {
    const { sent } = backend()
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia Marino')
    await user.type(organization(), 'wren')
    await user.click(await screen.findByRole('option', { name: /Wren & Co/ }))
    await user.type(textbox(/^Job title/), 'Planner')
    await user.type(textbox(/^Email/), 'sofia@wren.example')
    await user.type(textbox(/^Phone/), '555 0199')
    await user.selectOptions(status(), 'Qualified')
    await user.click(saveWith('Add contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({
      name: 'Sofia Marino',
      organization_id: 2,
      job_title: 'Planner',
      email: 'sofia@wren.example',
      phone: '555 0199',
      status: 'Qualified',
    })
  })

  it('can add a new organization along with the contact', async () => {
    const { sent } = backend()
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia Marino')
    await user.type(organization(), 'Quayside Events')
    await user.click(await screen.findByRole('option', { name: 'Add "Quayside Events"' }))
    await user.click(saveWith('Add contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({
      name: 'Sofia Marino',
      new_organization: 'Quayside Events',
      job_title: '',
      email: '',
      phone: '',
      status: 'Lead',
    })
  })

  it.each([
    ['/contacts', 'Lead'],
    ['/contacts?show=Lead', 'Lead'],
    ['/contacts?show=Qualified', 'Qualified'],
    ['/contacts?show=Customer', 'Customer'],
  ])('from %s starts with the status %s', async (address, expected) => {
    const { sent } = backend()
    const { user } = await openAdd(address)
    expect(status()).toHaveValue(expected)
    await user.type(textbox(/^Name/), 'Sofia Marino{Enter}')
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toMatchObject({ status: expected })
  })

  it('takes the status of the filter chosen on the table', async () => {
    backend()
    const { user } = showApp('/contacts')
    await user.click(await screen.findByRole('radio', { name: /^Customer/ }))
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(status()).toHaveValue('Customer')
  })

  it("from an organization's page is already linked to it", async () => {
    const { sent } = backend({ 'GET /organizations/1': { ...anOrganization(), contacts: [], deals: [] } })
    const { user } = await openAdd('/organizations/1')
    await waitFor(() => expect(organization()).toHaveValue('Harbor Foods'))
    expect(status()).toHaveValue('Lead')
    await user.type(textbox(/^Name/), 'Sofia Marino{Enter}')
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]).toEqual({
      method: 'POST',
      path: '/contacts',
      body: { name: 'Sofia Marino', organization_id: 1, job_title: '', email: '', phone: '', status: 'Lead' },
    })
  })
})

describe('editing a contact', () => {
  it("shows the contact's details", async () => {
    await openEdit()
    expect(within(dialog()).getByRole('heading', { name: 'Edit contact' })).toBeInTheDocument()
    expect(textbox(/^Name/)).toHaveValue('Maria Lopez')
    expect(textbox(/^Job title/)).toHaveValue('Buyer')
    expect(textbox(/^Email/)).toHaveValue('maria@harborfoods.example')
    expect(textbox(/^Phone/)).toHaveValue('555 0100')
    expect(organization()).toHaveValue('Harbor Foods')
    expect(status()).toHaveValue('Qualified')
  })

  it.each([
    ['name', /^Name/, 'Maria Reyes'],
    ['job_title', /^Job title/, 'Head buyer'],
    ['email', /^Email/, 'maria@reyes.example'],
    ['phone', /^Phone/, '555 0111'],
  ])('sends only the %s when only that changed', async (field, label, typed) => {
    const { user, sent } = await openEdit()
    await user.clear(textbox(label))
    await user.type(textbox(label), `${typed}{Enter}`)
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]).toEqual({ method: 'PATCH', path: '/contacts/1', body: { [field]: typed } })
  })

  it('sends only the status when only that changed', async () => {
    const { user, sent, replies } = await openEdit()
    // A name no other test saves, so the message can only be this one's.
    replies['PATCH /contacts/1'] = aContact({ name: 'Maria Reyes' })
    await user.selectOptions(status(), 'Customer')
    await user.click(saveWith('Save contact'))
    expect(await screen.findByText('Maria Reyes saved.')).toBeInTheDocument()
    expect(savesSent(sent)[0]!.body).toEqual({ status: 'Customer' })
  })

  it('sends an emptied box as empty', async () => {
    const { user, sent } = await openEdit()
    await user.clear(textbox(/^Phone/))
    await user.click(saveWith('Save contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({ phone: '' })
  })

  it('can move the contact to another organization', async () => {
    const { user, sent } = await openEdit()
    await user.clear(organization())
    await user.type(organization(), 'wren')
    await user.click(await screen.findByRole('option', { name: /Wren & Co/ }))
    await user.click(saveWith('Save contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({ organization_id: 2 })
  })

  it('can take the contact out of their organization', async () => {
    const { user, sent } = await openEdit()
    await user.clear(organization())
    // Moving on closes the list of organizations, which covers the rest of the form.
    await user.tab()
    await user.click(saveWith('Save contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({ organization_id: null })
  })

  it('can move the contact to a new organization', async () => {
    const { user, sent } = await openEdit()
    await user.clear(organization())
    await user.type(organization(), 'Quayside Events')
    await user.click(await screen.findByRole('option', { name: 'Add "Quayside Events"' }))
    await user.click(saveWith('Save contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({ new_organization: 'Quayside Events' })
  })

  it('shows blank boxes for what was never added', async () => {
    await openEdit(NOTHING_BUT_A_NAME)
    for (const name of [/^Job title/, /^Email/, /^Phone/]) expect(textbox(name)).toHaveValue('')
    expect(organization()).toHaveValue('')
    expect(status()).toHaveValue('Lead')
  })

  it('does not count those blanks as changes', async () => {
    const { user, sent } = await openEdit(NOTHING_BUT_A_NAME)
    await user.click(saveWith('Save contact'))
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({})
  })

  it('sends only what was added to a contact that had only a name', async () => {
    const { user, sent } = await openEdit(NOTHING_BUT_A_NAME)
    await user.type(textbox(/^Email/), 'maria@reyes.example{Enter}')
    await waitFor(() => expect(savesSent(sent)).toHaveLength(1))
    expect(savesSent(sent)[0]!.body).toEqual({ email: 'maria@reyes.example' })
  })
})

describe('when a contact is not saved', () => {
  it('shows each problem beside its field', async () => {
    backend({
      'POST /contacts': failure(422, 'Check the highlighted fields.', {
        email: 'Enter an email address.',
        organization_id: 'That organization no longer exists.',
      }),
    })
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia Marino')
    await user.type(textbox(/^Email/), 'sofia{Enter}')
    await waitFor(() => expect(textbox(/^Email/)).toHaveAccessibleDescription('Enter an email address.'))
    expect(organization()).toHaveAccessibleDescription('That organization no longer exists.')
    expect(textbox(/^Email/)).toHaveValue('sofia')
  })

  it('says why, and keeps what was typed', async () => {
    const { replies } = backend({ 'POST /contacts': failure(500, 'Something went wrong in Accountable.') })
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia Marino{Enter}')
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
    expect(textbox(/^Name/)).toHaveValue('Sofia Marino')

    replies['POST /contacts'] = aContact({ id: 2, name: 'Sofia Marino' })
    await user.click(saveWith('Add contact'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('closing the form', () => {
  it('closes at once when nothing was typed', async () => {
    const { sent } = backend()
    const { user } = await openAdd()
    await user.click(saveWith('Cancel'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(savesSent(sent)).toEqual([])
  })

  it('asks before losing what was typed, and saves nothing', async () => {
    const { sent } = backend()
    const { user } = await openAdd()
    await user.type(textbox(/^Name/), 'Sofia')
    await user.click(saveWith('Cancel'))
    await user.click(await screen.findByRole('button', { name: 'Leave without saving' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(savesSent(sent)).toEqual([])
  })
})
