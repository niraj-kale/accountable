import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it } from 'vitest'
import { SignInGate } from '../../auth/SignInGate'
import { LeaveGuard } from '../../components/LeaveGuard'
import { fakeAuth, JO, SAM } from '../../test-auth'
import { UserMenu } from './UserMenu'

/** The menu beside a box that counts as something to lose once typed in. */
function PageWithMenu() {
  const [text, setText] = useState('')
  return (
    <>
      <input aria-label="Note" value={text} onChange={(event) => setText(event.target.value)} />
      {text && <LeaveGuard />}
      <UserMenu />
    </>
  )
}

function showMenu() {
  const client = new QueryClient()
  client.setQueryData(['contacts'], ['loaded'])
  const router = createMemoryRouter([{ path: '/', element: <PageWithMenu /> }])
  render(
    <QueryClientProvider client={client}>
      <SignInGate>
        <RouterProvider router={router} />
      </SignInGate>
    </QueryClientProvider>,
  )
  return { client, user: userEvent.setup() }
}

const button = () => screen.getByRole('button', { name: 'Your account' })
const theme = (name: string) => screen.getByRole('menuitemradio', { name })
const signOut = () => screen.getByRole('menuitem', { name: 'Sign out' })
const signedOut = () => screen.findByRole('button', { name: 'Sign in' })

it("shows the person's initials, name and email", async () => {
  const { user } = showMenu()
  expect(button()).toHaveTextContent('SR')
  await user.click(button())
  expect(screen.getByRole('menu')).toHaveAccessibleDescription(`Sam Reed ${SAM.email}`)
})

it('shows the email once for someone without a name', async () => {
  fakeAuth.reset(JO)
  const { user } = showMenu()
  expect(button()).toHaveTextContent('J')
  await user.click(button())
  expect(screen.getAllByText(JO.email)).toHaveLength(1)
})

it('marks System until a theme is chosen, then marks the chosen one', async () => {
  const { user } = showMenu()
  await user.click(button())
  expect(theme('System')).toBeChecked()
  expect(theme('Dark')).not.toBeChecked()
  await user.click(theme('Dark'))
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  expect(localStorage.getItem('accountable-theme')).toBe('dark')
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  await user.click(button())
  expect(theme('Dark')).toBeChecked()
  expect(theme('System')).not.toBeChecked()
})

it('works by keyboard', async () => {
  const { user } = showMenu()
  button().focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('menu')).toBeInTheDocument()
  await user.keyboard('{End}{Enter}')
  expect(await signedOut()).toBeInTheDocument()
})

it('signs out this browser only, and drops the loaded records', async () => {
  const { user, client } = showMenu()
  await user.click(button())
  await user.click(signOut())
  expect(await signedOut()).toBeInTheDocument()
  expect(fakeAuth.signedOutWith).toEqual(['local'])
  expect(client.getQueryData(['contacts'])).toBeUndefined()
})

async function signOutWithSomethingTyped() {
  const view = showMenu()
  await view.user.type(screen.getByRole('textbox', { name: 'Note' }), 'Half a note')
  await view.user.click(button())
  await view.user.click(signOut())
  expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()
  expect(fakeAuth.signedOutWith).toEqual([])
  return view
}

it('stays signed in, with what was typed, on "Keep editing"', async () => {
  const { user } = await signOutWithSomethingTyped()
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('Half a note')
  expect(fakeAuth.signedOutWith).toEqual([])
})

it('signs out on "Leave without saving"', async () => {
  const { user } = await signOutWithSomethingTyped()
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(await signedOut()).toBeInTheDocument()
  expect(fakeAuth.signedOutWith).toEqual(['local'])
})
