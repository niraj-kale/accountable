import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { Messages, say, sayProblem } from './messages'

it('says what a change did, and closes when asked', async () => {
  render(<Messages />)
  const user = userEvent.setup()
  act(() => say('Maria Lopez saved.'))
  expect(await screen.findByText('Maria Lopez saved.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Close message' }))
  await waitFor(() => expect(screen.queryByText('Maria Lopez saved.')).not.toBeInTheDocument())
})

it('announces what went wrong', async () => {
  render(<Messages />)
  act(() => sayProblem("This change wasn't saved."))
  expect(await screen.findByRole('alert')).toHaveTextContent("This change wasn't saved.")
})
