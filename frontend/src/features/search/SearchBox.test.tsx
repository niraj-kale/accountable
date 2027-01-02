import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import { LeaveGuard } from '../../components/LeaveGuard'
import { failure, fakeBackend } from '../../test-utils'
import { SearchBox } from './SearchBox'

const NONE = { items: [], more: 0 }

const results = (changes = {}) => ({ organizations: NONE, contacts: NONE, deals: NONE, ...changes })

const HARBOR = results({
  organizations: { items: [{ id: 1, name: 'Harbor Foods', detail: 'Food' }], more: 3 },
  contacts: { items: [{ id: 2, name: 'Harbor Jones', detail: null }], more: 0 },
  deals: { items: [{ id: 3, name: 'Harbor renewal', detail: 'Harbor Foods' }], more: 0 },
})

const FORM_PAGE = (
  <>
    <LeaveGuard />
    Form page
  </>
)

function show(replies: Record<string, unknown> = { 'GET /search?q=harbor': HARBOR }, home: React.ReactNode = 'Home') {
  const backend = fakeBackend(replies)
  const router = createMemoryRouter([
    {
      element: (
        <>
          <SearchBox />
          <Outlet />
        </>
      ),
      children: [
        { path: '/', element: home },
        { path: '/organizations/1', element: 'Organization page' },
        { path: '/contacts/2', element: 'Contact page' },
        { path: '/deals/3', element: 'Deal page' },
      ],
    },
  ])
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  const box = screen.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
  return { ...backend, router, box, user: userEvent.setup() }
}

/** Fills the box in one go, so that only the whole word is asked for. */
async function searchFor(user: ReturnType<typeof userEvent.setup>, box: HTMLElement, text: string) {
  await user.click(box)
  await user.paste(text)
}

it('groups the results and says how many more there are', async () => {
  const { user, box } = show()
  await searchFor(user, box, 'harbor')
  const organizations = await screen.findByRole('group', { name: 'Organizations' })
  expect(within(organizations).getByRole('option', { name: /Harbor Foods.*Food/ })).toBeInTheDocument()
  expect(within(organizations).getByText('3 more')).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Contacts' })).queryByText(/more/)).not.toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Deals' })).toHaveTextContent('Harbor renewal')
})

it('leaves out a group with nothing in it', async () => {
  const only = results({ deals: { items: [{ id: 3, name: 'Harbor renewal', detail: null }], more: 0 } })
  const { user, box } = show({ 'GET /search?q=harbor': only })
  await searchFor(user, box, 'harbor')
  await screen.findByRole('group', { name: 'Deals' })
  expect(screen.getAllByRole('group')).toHaveLength(1)
})

it('says when nothing matches', async () => {
  const { user, box } = show({ 'GET /search?q=harbor': results() })
  await searchFor(user, box, 'harbor')
  expect(await screen.findByText('Nothing matches "harbor".')).toBeInTheDocument()
})

it('asks for what was typed, and for nothing when there are only spaces', async () => {
  const { user, box, sent } = show({ 'GET /search?q=a%20%26%20b': results() })
  await searchFor(user, box, '  ')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  expect(sent).toHaveLength(0)
  await user.paste('a & b ')
  expect(await screen.findByText('Nothing matches "a & b".')).toBeInTheDocument()
})

it('opens a record with the arrows and Enter, and empties the box', async () => {
  const { user, box } = show()
  await searchFor(user, box, 'harbor')
  await screen.findByRole('option', { name: /Harbor Jones/ })
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  expect(await screen.findByText('Contact page')).toBeInTheDocument()
  expect(box).toHaveValue('')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
})

it('closes the list with Escape', async () => {
  const { user, box } = show()
  await searchFor(user, box, 'harbor')
  await screen.findByRole('listbox')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  expect(screen.getByText('Home')).toBeInTheDocument()
})

it('opens a record with a click, and can open it again', async () => {
  const { user, box, router } = show()
  await searchFor(user, box, 'harbor')
  await user.click(await screen.findByRole('option', { name: /Harbor renewal/ }))
  expect(await screen.findByText('Deal page')).toBeInTheDocument()
  expect(box).toHaveValue('')
  await router.navigate('/')
  await searchFor(user, box, 'harbor')
  await user.click(await screen.findByRole('option', { name: /Harbor renewal/ }))
  expect(await screen.findByText('Deal page')).toBeInTheDocument()
})

it('opens nothing with Enter while the results are for older text', async () => {
  const { user, box, router } = show()
  await searchFor(user, box, 'harbor')
  await screen.findByRole('option', { name: /Harbor Jones/ })
  const answer = fetch
  vi.stubGlobal('fetch', (url: string, options: RequestInit) =>
    url.endsWith('harborx') ? new Promise(() => {}) : answer(url, options),
  )
  await user.keyboard('x{ArrowDown}{Enter}')
  expect(screen.getByRole('option', { name: /Harbor Jones/ })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
  expect(box).toHaveValue('harborx')
})

it('says why a search failed', async () => {
  const { user, box } = show({ 'GET /search?q=harbor': failure(500, 'Something went wrong.') })
  await searchFor(user, box, 'harbor')
  expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
})

it('asks before leaving a form with something typed', async () => {
  const { user, box } = show(undefined, FORM_PAGE)
  await searchFor(user, box, 'harbor')
  await user.click(await screen.findByRole('option', { name: /Harbor Jones/ }))
  expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(await screen.findByText('Contact page')).toBeInTheDocument()
})
