import { fireEvent, screen } from '@testing-library/react'
import { act } from 'react'
import { afterAll, expect, it, vi } from 'vitest'
import { fakeBackend } from './test-utils'

afterAll(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

it('starts the app at the address in the browser, ignoring stray second presses', async () => {
  fakeBackend({ 'GET /contacts': [] })
  vi.stubGlobal('scrollTo', () => {})
  window.history.pushState({}, '', '/contacts')
  document.body.innerHTML = '<div id="root"></div>'

  await act(() => import('./main'))

  expect(await screen.findByRole('heading', { name: 'No contacts yet' })).toBeInTheDocument()
  // The second half of a double click, on something else than the first half.
  const [skip, dashboard] = screen.getAllByRole('link')
  expect(fireEvent.mouseDown(skip!, { detail: 1 })).toBe(true)
  expect(fireEvent.mouseDown(dashboard!, { detail: 2 })).toBe(false)
})
