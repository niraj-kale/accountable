import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fakeAuth, PASSWORD, SAM } from '../test-auth'
import { fakeBackend, showApp } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())
beforeEach(() => fakeAuth.reset(null))

async function signIn(user: UserEvent, password = PASSWORD) {
  await user.type(await screen.findByLabelText('Email'), SAM.email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('shows only the sign-in screen when signed out, and asks the backend for nothing', async () => {
  const backend = fakeBackend()
  showApp('/contacts')
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(backend.sent).toEqual([])
})

it('opens the page at the address asked for after signing in', async () => {
  fakeBackend({ 'GET /contacts': [] })
  const { user } = showApp('/contacts')
  await signIn(user)
  expect(await screen.findByRole('heading', { name: 'No contacts yet' })).toBeInTheDocument()
})

it('says when the email or password is wrong', async () => {
  fakeBackend()
  const { user } = showApp()
  await signIn(user, 'wrong')
  expect(await screen.findByRole('alert')).toHaveTextContent("That email or password isn't right.")
})

it("says when sign-in can't be reached", async () => {
  fakeBackend()
  fakeAuth.loseSupabase()
  const { user } = showApp()
  await signIn(user)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    "Sign-in can't be reached. Check that you're online, then try again.",
  )
})
