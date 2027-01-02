import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { request } from '../api/client'
import { fakeAuth, JO, PASSWORD, SAM } from '../test-auth'
import { aContact, failure, fakeBackend, showApp } from '../test-utils'
import { useSession } from './session'
import { SignInGate } from './SignInGate'

afterEach(() => vi.unstubAllGlobals())

const cover = () => screen.queryByRole('dialog', { name: 'Sign in' })
const description = () => screen.getByRole('textbox', { name: /What happened/ })

async function signInOnCover(user: UserEvent, email = SAM.email) {
  const form = within(screen.getByRole('dialog', { name: 'Sign in' }))
  await user.type(form.getByLabelText('Email'), email)
  await user.type(form.getByLabelText('Password'), PASSWORD)
  await user.click(form.getByRole('button', { name: 'Sign in' }))
}

async function openContact() {
  const backend = fakeBackend({
    'GET /contacts/1': { ...aContact(), deals: [] },
    'GET /contacts/1/timeline': [],
    'GET /organizations': [],
  })
  const view = showApp('/contacts/1')
  await screen.findByRole('region', { name: 'Timeline' })
  return { ...view, backend }
}

it('sends the token with each request', async () => {
  await openContact()
  const headers = { Authorization: `Bearer ${fakeAuth.token()}` }
  expect(fetch).toHaveBeenCalledWith('/api/contacts/1', expect.objectContaining({ headers }))
})

it('keeps what was typed in the activity form under the cover', async () => {
  const { user } = await openContact()
  await user.type(description(), 'Half a note')
  act(() => fakeAuth.end())
  expect(cover()).toBeInTheDocument()
  await signInOnCover(user)
  await waitFor(() => expect(cover()).not.toBeInTheDocument())
  expect(description()).toHaveValue('Half a note')
})

it('covers an open dialog when a request is refused, and keeps what was typed in it', async () => {
  const { user, backend } = await openContact()
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const name = () => within(screen.getByRole('dialog', { name: /Edit/ })).getByRole('textbox', { name: /Name/ })
  await user.clear(name())
  await user.type(name(), 'Maria L')
  backend.replies['PATCH /contacts/1'] = failure(401, 'Sign in again.')
  await user.click(screen.getByRole('button', { name: /Save/ }))

  expect(await screen.findByRole('dialog', { name: 'Sign in' })).toBeInTheDocument()
  await signInOnCover(user)
  await waitFor(() => expect(cover()).not.toBeInTheDocument())
  expect(name()).toHaveValue('Maria L')
})

it('loads the page again once signed in again', async () => {
  const { user, backend } = await openContact()
  act(() => fakeAuth.end())
  const before = backend.sent.length
  await signInOnCover(user)
  await waitFor(() => expect(backend.sent.slice(before).map((sent) => sent.path)).toContain('/contacts/1'))
})

it('gives a different person a fresh app', async () => {
  const { user } = await openContact()
  await user.type(description(), 'Half a note')
  act(() => fakeAuth.end())
  await signInOnCover(user, JO.email)
  await waitFor(() => expect(cover()).not.toBeInTheDocument())
  await screen.findByRole('region', { name: 'Timeline' })
  expect(description()).toHaveValue('')
})

it("isn't ended by Supabase being out of reach when the token needs renewing", async () => {
  await openContact()
  fakeAuth.loseSupabase()
  await expect(request('GET', '/contacts/1')).rejects.toThrow("Sign-in can't be reached")
  expect(cover()).not.toBeInTheDocument()
})

it("stays signed in when reloaded while Supabase can't renew the sign-in", async () => {
  fakeAuth.loseSupabase()
  fakeBackend({
    'GET /contacts/1': { ...aContact(), deals: [] },
    'GET /contacts/1/timeline': [],
    'GET /organizations': [],
  })
  showApp('/contacts/1')
  expect(await screen.findByRole('alert')).toHaveTextContent("Sign-in can't be reached")
  expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()

  act(() => fakeAuth.findSupabase())
  expect(await screen.findByRole('region', { name: 'Timeline' })).toBeInTheDocument()
})

it('shows the sign-in screen if the stored sign-in turns out to be over', async () => {
  fakeAuth.loseSupabase()
  showApp('/contacts/1')
  await screen.findByRole('alert')
  act(() => fakeAuth.end())
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
})

it("ignores a refusal of a token that's no longer in use", async () => {
  await openContact()
  let answer!: (reply: Response) => void
  vi.mocked(fetch).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
  const late = request('GET', '/deals').catch(() => {})
  await waitFor(() => expect(answer).toBeDefined())
  act(() => fakeAuth.renew())
  await act(async () => {
    answer(failure(401, 'Sign in again.'))
    await late
  })
  expect(cover()).not.toBeInTheDocument()
})

it("gives the person's name and email, and signing out drops what was loaded", async () => {
  let session!: ReturnType<typeof useSession>
  function Probe() {
    session = useSession()
    return null
  }
  const client = new QueryClient()
  client.setQueryData(['contacts'], [aContact()])
  render(
    <QueryClientProvider client={client}>
      <SignInGate>
        <Probe />
      </SignInGate>
    </QueryClientProvider>,
  )
  expect(session).toMatchObject({ name: 'Sam Reed', email: SAM.email })
  await act(() => session.signOut())
  expect(fakeAuth.signedOutWith).toEqual(['local'])
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  expect(cover()).not.toBeInTheDocument()
  expect(client.getQueryData(['contacts'])).toBeUndefined()
})
