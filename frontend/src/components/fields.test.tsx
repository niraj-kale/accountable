import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import { META } from '../test-utils'
import { DateField, MoneyField, NotesField, PercentField, readPercent, SelectField } from './fields'
import { FormDialog } from './FormDialog'
import { MetaProvider } from './Shell'

function show(fields: ReactNode, defaults: Record<string, string | null>) {
  const save = vi.fn().mockResolvedValue({})
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <MetaProvider value={META}>
          <FormDialog title="A form" action="Save" defaults={defaults} save={save} onClose={() => {}}>
            {fields}
          </FormDialog>
        </MetaProvider>
      ),
    },
  ])
  render(<RouterProvider router={router} />)
  return { user: userEvent.setup(), save }
}

const submit = () => screen.getByRole('button', { name: 'Save' })
const textbox = (name: RegExp) => screen.getByRole('textbox', { name })

it.each([
  ['lots', 'Enter an amount, such as $48,000.'],
  ['10.50', 'Use whole dollars, without cents.'],
  ['1000000000', 'Use $999,999,999 or less.'],
])('says what is wrong with an amount of %s', async (typed, message) => {
  const { user, save } = show(<MoneyField name="value" label="Value" />, { value: '' })
  await user.type(textbox(/^Value/), `${typed}{Enter}`)
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(textbox(/^Value/)).toBeInvalid()
  expect(textbox(/^Value/)).toHaveAccessibleDescription(message)
  expect(save).not.toHaveBeenCalled()
})

it.each(['', '48000', '$48,000'])('accepts "%s" as an amount', async (typed) => {
  const { user, save } = show(<MoneyField name="value" label="Value" />, { value: typed })
  await user.click(submit())
  await waitFor(() => expect(save).toHaveBeenCalledWith({ value: typed }))
})

it.each(['101', '2.5', 'half'])('refuses %s as a probability', async (typed) => {
  const { user, save } = show(<PercentField name="probability" label="Probability" />, { probability: '' })
  await user.type(textbox(/^Probability/), `${typed}{Enter}`)
  expect(await screen.findByText('Use a whole number from 0 to 100.')).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
})

it.each(['', '0', '100', '50 %'])('accepts "%s" as a probability', async (typed) => {
  const { user, save } = show(<PercentField name="probability" label="Probability" />, { probability: typed })
  await user.click(submit())
  await waitFor(() => expect(save).toHaveBeenCalledWith({ probability: typed }))
})

it('reads a probability as a number, and a blank one as none', () => {
  expect([readPercent('50 %'), readPercent('0'), readPercent(' ')]).toEqual([50, 0, null])
})

it('can show a probability that cannot be changed', async () => {
  const { user } = show(<PercentField name="probability" label="Probability" readOnly />, { probability: '100' })
  await user.type(textbox(/^Probability/), '5')
  expect(textbox(/^Probability/)).toHaveValue('100')
})

it('tells the form which option was picked from a list, and saves it', async () => {
  const picked = vi.fn()
  const { user, save } = show(<SelectField name="stage" label="Stage" options={['New', 'Won']} onPicked={picked} />, {
    stage: 'New',
  })
  await user.selectOptions(screen.getByRole('combobox', { name: 'Stage' }), 'Won')
  expect(picked).toHaveBeenCalledWith('Won')
  await user.click(submit())
  await waitFor(() => expect(save).toHaveBeenCalledWith({ stage: 'Won' }))
})

const dateField = <DateField name="on" label="Date" />
const parts = () => within(screen.getByRole('group', { name: /^Date/ })).getAllByRole('spinbutton')
const shown = () =>
  parts()
    .map((part) => part.textContent)
    .join('/')

it('picks a date from a calendar that opens on today', async () => {
  const { user, save } = show(dateField, { on: null })
  await user.click(screen.getByRole('button', { name: /^Choose date/ }))
  await user.click(await screen.findByRole('button', { name: /October 20, 2026/ }))
  await waitFor(() => expect(shown()).toBe('10/20/2026'))
  await user.click(submit())
  await waitFor(() => expect(save).toHaveBeenCalledWith({ on: '2026-10-20' }))
})

it('clears a date, and puts the cursor back in it', async () => {
  const { user, save } = show(dateField, { on: '2026-10-20' })
  await user.click(screen.getByRole('button', { name: 'Clear date' }))
  expect(shown()).toBe('mm/dd/yyyy')
  expect(parts()[0]).toHaveFocus()
  await user.click(submit())
  await waitFor(() => expect(save).toHaveBeenCalledWith({ on: null }))
})

it.each([
  ['10', 'Finish the date, or clear it.'],
  ['02312026', "There's no such date. Check the day."],
])('says what is wrong with a date typed as %s, and does not save', async (typed, message) => {
  const { user, save } = show(dateField, { on: null })
  await user.click(parts()[0]!)
  await user.keyboard(`${typed}{Enter}`)
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
})

it('counts half a date as something to lose', async () => {
  const { user } = show(dateField, { on: null })
  await user.click(parts()[0]!)
  await user.keyboard('10')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument()
})

it('saves when Enter is pressed in a date', async () => {
  const { user, save } = show(dateField, { on: '2026-10-20' })
  await user.click(parts()[1]!)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
})

it('saves when Enter is pressed on a list', async () => {
  const { user, save } = show(<SelectField name="stage" label="Stage" options={['New', 'Won']} />, { stage: 'Won' })
  await user.click(screen.getByRole('combobox', { name: 'Stage' }))
  await user.keyboard('{Enter}')
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
})

it('keeps the browser from undoing typing elsewhere when Ctrl+Z or Cmd+Z is pressed in a date', () => {
  show(dateField, { on: '2026-10-20' })
  const press = (keys: KeyboardEventInit) => fireEvent.keyDown(parts()[0]!, keys)
  expect(press({ key: 'z', ctrlKey: true })).toBe(false)
  expect(press({ key: 'z', metaKey: true })).toBe(false)
  expect(press({ key: 'z' })).toBe(true)
})

it.each(['{Control>}{Enter}{/Control}', '{Meta>}{Enter}{/Meta}'])('saves notes on %s', async (keys) => {
  const { user, save } = show(<NotesField name="notes" label="Notes" />, { notes: '' })
  await user.type(textbox(/^Notes/), `Line one${keys}`)
  await waitFor(() => expect(save).toHaveBeenCalledWith({ notes: 'Line one' }))
})

it('starts a new line in notes on Enter alone', async () => {
  const { user, save } = show(<NotesField name="notes" label="Notes" />, { notes: '' })
  await user.type(textbox(/^Notes/), 'Line one{Enter}Line two')
  expect(textbox(/^Notes/)).toHaveValue('Line one\nLine two')
  expect(save).not.toHaveBeenCalled()
})
