import { screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { failure, fakeBackend, showApp } from './test-utils'

afterEach(() => vi.unstubAllGlobals())

it('says so when there is no page at an address', async () => {
  fakeBackend()
  showApp('/nowhere')
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/not|found|exist/i)
})

it("says what's wrong when the backend can't tell it the date", async () => {
  fakeBackend({ 'GET /meta': failure(500, 'Something went wrong in Accountable.') })
  showApp('/')
  expect(await screen.findByText('Something went wrong in Accountable.')).toBeInTheDocument()
})
