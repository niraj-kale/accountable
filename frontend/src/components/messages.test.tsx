import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Messages, sayWithUndo } from './messages'

beforeEach(() => void vi.useFakeTimers())
afterEach(async () => {
  // Messages outlive the page that showed them, so let them all close.
  await act(() => vi.advanceTimersByTimeAsync(11_000))
  vi.useRealTimers()
})

const undoButtons = () => screen.queryAllByRole('button', { name: 'Undo' })
const pressUndoKeys = () => act(async () => void fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true }))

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

async function winTwo(first: () => void, second: () => void) {
  render(<Messages />)
  await act(async () => {
    sayWithUndo('Harbor Foods renewal won.', first)
    await vi.advanceTimersByTimeAsync(4_000)
  })
  await act(async () => {
    sayWithUndo('Fleet tracking won.', second)
    await vi.advanceTimersByTimeAsync(500)
  })
}

it('offers Undo for the full 10 seconds even when another message appears', async () => {
  await winTwo(vi.fn(), vi.fn())
  await act(() => vi.advanceTimersByTimeAsync(5_000)) // 9.5 seconds after the first, 5.5 after the second
  expect(screen.getByText('Harbor Foods renewal won.')).toBeInTheDocument()
  expect(undoButtons()).toHaveLength(2)
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(screen.queryByText('Harbor Foods renewal won.')).not.toBeInTheDocument()
  expect(undoButtons()).toHaveLength(1)
})

it('Ctrl+Z undoes the latest, then the one before', async () => {
  const [first, second] = [vi.fn(), vi.fn()]
  await winTwo(first, second)
  await pressUndoKeys()
  expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1])
  await pressUndoKeys()
  expect([first.mock.calls.length, second.mock.calls.length]).toEqual([1, 1])
  await pressUndoKeys()
  expect([first.mock.calls.length, second.mock.calls.length]).toEqual([1, 1])
})

it('pressing Undo twice undoes once', async () => {
  render(<Messages />)
  const undone = vi.fn()
  await act(async () => {
    sayWithUndo('Harbor Foods renewal won.', undone)
    await vi.advanceTimersByTimeAsync(500)
  })
  const undo = screen.getByRole('button', { name: 'Undo' })
  await act(async () => {
    fireEvent.click(undo)
    fireEvent.click(undo)
  })
  expect(undone).toHaveBeenCalledOnce()
})

it.each([
  [
    'a part of a date',
    <form>
      <div role="spinbutton" tabIndex={0} data-testid="here" />
    </form>,
  ],
  [
    "a form's button",
    <form>
      <button type="button" data-testid="here" />
    </form>,
  ],
  [
    'a dialog',
    <div role="dialog">
      <button type="button" data-testid="here" />
    </div>,
  ],
  [
    'a question',
    <div role="alertdialog">
      <button type="button" data-testid="here" />
    </div>,
  ],
])('Ctrl+Z in %s leaves the saved change alone', async (_, place) => {
  render(
    <>
      <Messages />
      {place}
    </>,
  )
  const undone = vi.fn()
  await act(async () => {
    sayWithUndo('Harbor Foods renewal won.', undone)
    await vi.advanceTimersByTimeAsync(500)
  })
  await act(async () => void fireEvent.keyDown(screen.getByTestId('here'), { key: 'z', ctrlKey: true }))
  expect(undone).not.toHaveBeenCalled()
  expect(undoButtons()).toHaveLength(1)
})
