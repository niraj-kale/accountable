import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import { LeaveGuard } from './LeaveGuard'

/** Two forms with something typed in the first, where the second can be closed. */
function TwoForms({ second }: { second: () => boolean }) {
  const [both, setBoth] = useState(true)
  return (
    <>
      <LeaveGuard />
      {both && <LeaveGuard when={second} />}
      <button onClick={() => setBoth(false)}>Close the second</button>
    </>
  )
}

async function show(second = () => true) {
  const router = createMemoryRouter([
    { path: '/', element: <TwoForms second={second} /> },
    { path: '/deals', element: 'Deals' },
  ])
  render(<RouterProvider router={router} />)
  return { user: userEvent.setup(), leave: () => act(() => router.navigate('/deals')) }
}

it('asks once when two forms have something to lose, without a warning from the router', async () => {
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { user, leave } = await show()
  await leave()
  expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
  expect(warned).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(await screen.findByText('Deals')).toBeInTheDocument()
})

it('still asks for the first form once the second is closed', async () => {
  const { user, leave } = await show()
  await user.click(screen.getByRole('button', { name: 'Close the second' }))
  await leave()
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  expect(screen.getByRole('button', { name: 'Close the second' })).toBeInTheDocument()
})

it('asks for the first form while the second has nothing to lose', async () => {
  const { leave } = await show(() => false)
  await leave()
  expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
})

it('asks nothing when there is nothing to lose by the time the page is left', async () => {
  let typed = true
  const router = createMemoryRouter([
    { path: '/', element: <LeaveGuard when={() => typed} /> },
    { path: '/deals', element: 'Deals' },
  ])
  render(<RouterProvider router={router} />)
  const closeTab = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(closeTab()).toBe(false)
  typed = false
  expect(closeTab()).toBe(true)
  await act(() => router.navigate('/deals'))
  expect(await screen.findByText('Deals')).toBeInTheDocument()
})
