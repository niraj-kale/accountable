import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { TextField } from './fields'
import { FormDialog } from './FormDialog'

const save = vi.fn()
const onSaved = vi.fn()
const onClose = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  save.mockReset().mockResolvedValue({ id: 1 })
})

function show() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>The page before</p> },
      {
        path: '/contacts',
        element: (
          <FormDialog
            title="Add contact"
            action="Add contact"
            defaults={{ name: '', phone: '' }}
            save={save}
            onSaved={onSaved}
            onClose={onClose}
          >
            <TextField name="name" label="Name" required />
            <TextField name="phone" label="Phone" />
          </FormDialog>
        ),
      },
    ],
    { initialEntries: ['/', '/contacts'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return { user: userEvent.setup(), router }
}

const nameBox = () => screen.getByRole('textbox', { name: /Name/ })

it('puts the cursor in the first field', async () => {
  show()
  await waitFor(() => expect(nameBox()).toHaveFocus())
})

it('saves what was typed when Enter is pressed, then closes', async () => {
  const { user } = show()
  await user.type(nameBox(), 'Maria Lopez{Enter}')
  expect(save).toHaveBeenCalledWith({ name: 'Maria Lopez', phone: '' })
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 1 }))
  expect(onClose).toHaveBeenCalledOnce()
})

it('saves once, even if Enter is pressed twice', async () => {
  let finish: (saved: unknown) => void = () => {}
  save.mockReturnValue(new Promise((done) => (finish = done)))
  const { user } = show()
  await user.type(nameBox(), 'Maria{Enter}{Enter}')
  await user.click(screen.getByRole('button', { name: 'Saving' }))
  expect(save).toHaveBeenCalledOnce()
  finish({ id: 1 })
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
})

it('a failed save keeps the text and shows each message beside its field', async () => {
  save.mockRejectedValueOnce(
    new ApiError(422, 'Check the highlighted fields.', { phone: 'Use 300 characters or fewer.' }),
  )
  const { user } = show()
  await user.type(nameBox(), 'Maria Lopez')
  await user.type(screen.getByRole('textbox', { name: 'Phone' }), '555{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Check the highlighted fields.')
  const phone = screen.getByRole('textbox', { name: 'Phone' })
  expect(phone).toHaveValue('555')
  expect(phone).toBeInvalid()
  expect(phone).toHaveAccessibleDescription('Use 300 characters or fewer.')
  expect(phone).toHaveFocus()
  expect(nameBox()).toHaveValue('Maria Lopez')
  expect(onClose).not.toHaveBeenCalled()

  await user.type(phone, '{Enter}')
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
})

it('a message for a field that is not on the form is still shown', async () => {
  save.mockRejectedValueOnce(new ApiError(422, 'Check the highlighted fields.', { other: 'Something else is wrong.' }))
  const { user } = show()
  await user.type(nameBox(), 'Maria{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Something else is wrong.')
})

it('closes straight away when nothing was typed', async () => {
  const { user } = show()
  await waitFor(() => expect(nameBox()).toHaveFocus())
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledOnce()
})

it.each(['Escape', 'Cancel'])('asks before losing changes: %s', async (way) => {
  const { user } = show()
  await user.type(nameBox(), 'Maria')
  const leave = () =>
    way === 'Escape' ? user.keyboard('{Escape}') : user.click(screen.getByRole('button', { name: 'Cancel' }))
  await leave()
  expect(screen.getByText('Leave without saving?')).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  expect(nameBox()).toHaveValue('Maria')
  await waitFor(() => expect(nameBox().closest('form')).toContainElement(document.activeElement as HTMLElement))
  await leave()
  await user.click(screen.getByRole('button', { name: 'Leave without saving' }))
  expect(onClose).toHaveBeenCalledOnce()
})

it("asks before the browser's Back button loses changes", async () => {
  const { user, router } = show()
  await user.type(nameBox(), 'Maria')
  await router.navigate(-1)
  expect(await screen.findByText('Leave without saving?')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/contacts')
  await user.click(screen.getByRole('button', { name: 'Keep editing' }))
  expect(nameBox()).toHaveValue('Maria')
  await router.navigate(-1)
  await user.click(await screen.findByRole('button', { name: 'Leave without saving' }))
  await waitFor(() => expect(screen.getByText('The page before')).toBeInTheDocument())
})
