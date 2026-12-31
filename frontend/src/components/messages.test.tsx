import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Messages, sayWithUndo } from './messages'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('offers Undo for 10 seconds, and then no longer', async () => {
  render(<Messages />)
  const undone = vi.fn()
  await act(async () => {
    sayWithUndo('Harbor Foods renewal won.', undone)
    await vi.advanceTimersByTimeAsync(9_500)
  })
  expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  expect(undone).not.toHaveBeenCalled()
})
