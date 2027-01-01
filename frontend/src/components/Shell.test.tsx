import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aDashboard, failure, fakeBackend, META, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const section = (name: string) =>
  within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('link', { name })

it('opens on the Dashboard, with all five sections one click away', async () => {
  fakeBackend({ 'GET /dashboard': aDashboard(), 'GET /contacts': [] })
  const { user, router } = showApp('/')
  const links = within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline'])
  expect(section('Dashboard')).toHaveAttribute('aria-current', 'page')
  await user.click(section('Contacts'))
  expect(router.state.location.pathname).toBe('/contacts')
  expect(section('Contacts')).toHaveAttribute('aria-current', 'page')
  expect(section('Dashboard')).not.toHaveAttribute('aria-current')
})

it('starts with a link that skips to the page', async () => {
  fakeBackend({ 'GET /contacts': [] })
  const { user } = showApp('/contacts')
  await user.tab()
  const skip = screen.getByRole('link', { name: 'Skip to the page' })
  expect(skip).toHaveFocus()
  const page = await screen.findByRole('main')
  expect(skip).toHaveAttribute('href', `#${page.id}`)
})

it('loads the page once the backend answers after trying again', async () => {
  const backend = fakeBackend({
    'GET /meta': failure(500, 'Something went wrong in Accountable.'),
    'GET /contacts': [],
  })
  const { user } = showApp('/contacts')
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong in Accountable.')
  backend.replies['GET /meta'] = META
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'No contacts yet' })).toBeInTheDocument()
})

const lookBack = () => act(async () => void window.dispatchEvent(new Event('focus')))

it('loads everything again when a window left open is looked at on a new day', async () => {
  const backend = fakeBackend({ 'GET /organizations': [] })
  showApp('/organizations')
  const asked = (path: string) => backend.sent.filter((request) => request.path === path).length
  await screen.findByRole('heading', { name: 'No organizations yet' })

  await lookBack()
  await waitFor(() => expect(asked('/meta')).toBe(2))
  expect(asked('/organizations')).toBe(1)

  backend.replies['GET /meta'] = { ...META, today: '2026-10-16' }
  await lookBack()
  await waitFor(() => expect(asked('/organizations')).toBe(2))
})

it('says when there is nothing at an address, and leads to the dashboard', async () => {
  fakeBackend({ 'GET /dashboard': aDashboard() })
  const { user, router } = showApp('/nowhere')
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByText("There's nothing at this address.")).toBeInTheDocument()
  await waitFor(() => expect(document.title).toBe('Page not found | Accountable'))
  await user.click(screen.getByRole('link', { name: 'Go to the dashboard' }))
  expect(router.state.location.pathname).toBe('/')
})

const toggle = (name: 'Dark mode' | 'Light mode') => screen.getByRole('button', { name })

it('has a button for the other mode, on every page', async () => {
  fakeBackend({ 'GET /contacts': [], 'GET /organizations': [] })
  const { user } = showApp('/contacts')
  await user.click(toggle('Dark mode'))
  expect(toggle('Light mode')).toBeInTheDocument()
  await user.click(section('Organizations'))
  await user.click(toggle('Light mode'))
  expect(toggle('Dark mode')).toBeInTheDocument()
})

it('has the button on a page that can’t load', async () => {
  fakeBackend({ 'GET /meta': failure(500, 'Something went wrong in Accountable.') })
  showApp('/contacts')
  await screen.findByRole('alert')
  expect(toggle('Dark mode')).toBeInTheDocument()
})

it('starts in dark mode when that was chosen before', () => {
  localStorage.setItem('accountable-theme', 'dark')
  fakeBackend({ 'GET /contacts': [] })
  showApp('/contacts')
  expect(toggle('Light mode')).toBeInTheDocument()
})
