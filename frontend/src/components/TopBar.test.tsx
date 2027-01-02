import { act, screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { fakeAuth } from '../test-auth'
import { aContact, aDeal, failure, fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const NONE = { items: [], more: 0 }

const backend = (replies: Record<string, unknown> = {}) =>
  fakeBackend({
    'GET /contacts': [],
    'GET /organizations': [],
    'GET /deals': [aDeal()],
    'GET /contacts/1': { ...aContact(), deals: [] },
    'GET /contacts/1/timeline': [],
    'GET /search?q=maria': {
      organizations: NONE,
      contacts: { items: [{ id: 1, name: 'Maria Lopez', detail: 'Harbor Foods' }], more: 0 },
      deals: NONE,
    },
    ...replies,
  })

const searchBox = () => screen.getByRole('combobox', { name: 'Search organizations, contacts and deals' })

async function chooseMaria(user: UserEvent) {
  await user.click(searchBox())
  await user.paste('maria')
  await user.click(await screen.findByRole('option', { name: /Maria Lopez/ }))
}

it.each(['/organizations', '/contacts', '/deals', '/pipeline', '/nowhere'])('has the search box on %s', (address) => {
  backend()
  showApp(address)
  expect(searchBox()).toBeInTheDocument()
})

it('has the search box on a page that can’t load', async () => {
  backend({ 'GET /meta': failure(500, 'Something went wrong in Accountable.') })
  showApp('/contacts')
  await screen.findByRole('alert')
  expect(searchBox()).toBeInTheDocument()
})

it('opens a record found from another page, and empties the box', async () => {
  backend()
  const { user, router } = showApp('/organizations')
  await screen.findByRole('heading', { name: 'No organizations yet' })
  await chooseMaria(user)
  expect(await screen.findByRole('region', { name: 'Timeline' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/contacts/1')
  expect(searchBox()).toHaveValue('')
})

it('asks before a result replaces a page with something typed', async () => {
  backend({
    'GET /contacts/2': { ...aContact({ id: 2, name: 'Sam Jones' }), deals: [] },
    'GET /contacts/2/timeline': [],
  })
  const { user, router } = showApp('/contacts/2')
  await user.type(await screen.findByRole('textbox', { name: /What happened/ }), 'Half a note')
  await chooseMaria(user)
  expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  expect(router.state.location.pathname).toBe('/contacts/2')
  expect(screen.getByRole('textbox', { name: /What happened/ })).toHaveValue('Half a note')
})

it('closes the list of results when the sign-in ends', async () => {
  backend()
  const { user } = showApp('/contacts')
  await user.click(searchBox())
  await user.paste('maria')
  await screen.findByRole('option', { name: /Maria Lopez/ })
  act(() => fakeAuth.end())
  expect(screen.queryByRole('listbox', { hidden: true })).not.toBeInTheDocument()
})

const accountButton = () => screen.getByRole('button', { name: 'Your account' })

async function chooseFromMenu(user: UserEvent, role: 'menuitem' | 'menuitemradio', name: string) {
  await user.click(accountButton())
  await user.click(screen.getByRole(role, { name }))
}

it.each(['/organizations', '/contacts', '/deals', '/pipeline', '/nowhere'])('has the user menu on %s', (address) => {
  backend()
  showApp(address)
  expect(accountButton()).toHaveTextContent('SR')
})

it('has the user menu on a page that can’t load', async () => {
  backend({ 'GET /meta': failure(500, 'Something went wrong in Accountable.') })
  showApp('/contacts')
  await screen.findByRole('alert')
  expect(accountButton()).toBeInTheDocument()
})

it('keeps the chosen theme from page to page', async () => {
  backend()
  const { user, router } = showApp('/contacts')
  await chooseFromMenu(user, 'menuitemradio', 'Dark')
  await act(() => router.navigate('/organizations'))
  await user.click(accountButton())
  expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

it('asks before signing out with something typed on the page', async () => {
  backend()
  const { user } = showApp('/contacts/1')
  await user.type(await screen.findByRole('textbox', { name: /What happened/ }), 'Half a note')
  await chooseFromMenu(user, 'menuitem', 'Sign out')
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(screen.getByRole('textbox', { name: /What happened/ })).toHaveValue('Half a note')
})

it('signs out to the sign-in screen', async () => {
  backend()
  const { user } = showApp('/contacts')
  await chooseFromMenu(user, 'menuitem', 'Sign out')
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
})

it('closes the user menu when the sign-in ends', async () => {
  backend()
  const { user } = showApp('/contacts')
  await user.click(accountButton())
  act(() => fakeAuth.end())
  expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument()
})
