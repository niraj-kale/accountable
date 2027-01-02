import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { ignoreStraySecondPresses } from './secondPress'

const pressed = vi.fn()

beforeAll(ignoreStraySecondPresses)
beforeEach(async () => {
  pressed.mockReset()
  // Another key, so a press in one test isn't the first half of a press in the next
  await userEvent.keyboard('{Shift}')
})

afterEach(() => vi.useRealTimers())

/** Each button goes once it's pressed, and the next takes its place. */
function Moving() {
  const [gone, setGone] = useState(0)
  return ['First', 'Second', 'Third'].slice(gone).map((name) => (
    <button
      key={name}
      ref={(button) => {
        if (name === 'Second' && gone === 1) button?.focus()
      }}
      onClick={() => {
        pressed(name)
        setGone(gone + 1)
      }}
    >
      {name}
    </button>
  ))
}

const button = (name: string) => screen.getByRole('button', { name })

/** The second click of a double click, on whatever is there by then. */
function clickAgain(target: Element, count = 2) {
  for (const type of ['mousedown', 'mouseup', 'click']) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: count }))
  }
}

it('the second click of a double click does nothing to what has moved under it', async () => {
  render(<Moving />)
  await userEvent.click(button('First'))
  clickAgain(button('Second'))
  clickAgain(button('Second'), 3)
  expect(pressed.mock.calls).toEqual([['First']])
})

it('two separate clicks both count', async () => {
  render(<Moving />)
  await userEvent.click(button('First'))
  await userEvent.click(button('Second'))
  expect(pressed.mock.calls).toEqual([['First'], ['Second']])
})

/** Moves the clock that events are timed by, without waiting. */
const later = (wait: number) => void vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + wait })

it('a click that only closed a calendar is not the first half of a double click', async () => {
  render(
    <>
      <DialogTrigger>
        <Button>Calendar</Button>
        <Popover data-calendar>
          <Dialog aria-label="Calendar">October</Dialog>
        </Popover>
      </DialogTrigger>
      <Moving />
    </>,
  )
  const first = button('First')
  await userEvent.click(button('Calendar'))
  await userEvent.click(document.body)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  act(() => clickAgain(first))
  act(() => clickAgain(button('Second'), 3))
  expect(pressed.mock.calls).toEqual([['First']])
})

it('a click counts when the one before it never reached the page', async () => {
  render(<Moving />)
  await userEvent.click(button('First'))
  later(1100)
  act(() => clickAgain(button('Second')))
  act(() => clickAgain(button('Third'), 3))
  expect(pressed.mock.calls).toEqual([['First'], ['Second']])
})

it('a second click that is held down is still ignored when it is let go', async () => {
  render(<Moving />)
  await userEvent.click(button('First'))
  const press = (type: string) =>
    button('Second').dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 2 }))
  press('mousedown')
  later(1100)
  press('mouseup')
  press('click')
  expect(pressed.mock.calls).toEqual([['First']])
})

it('a double click on something that stays put counts twice, wherever in it the clicks land', async () => {
  render(
    <button onClick={() => pressed('Sort')}>
      <span>Name</span> <i>up</i>
    </button>,
  )
  await userEvent.click(screen.getByText('Name'))
  clickAgain(screen.getByText('up'))
  expect(pressed).toHaveBeenCalledTimes(2)
})

it.each(['{Enter}', ' '])(
  'the same key pressed twice does nothing to what has the focus by then: "%s"',
  async (key) => {
    render(<Moving />)
    button('First').focus()
    await userEvent.keyboard(key)
    expect(button('Second')).toHaveFocus()
    await userEvent.keyboard(key)
    expect(pressed.mock.calls).toEqual([['First']])
  },
)

it('a key held down does nothing to what has the focus by then', async () => {
  render(<Moving />)
  button('First').focus()
  await userEvent.keyboard('{Enter>9/}')
  expect(pressed.mock.calls).toEqual([['First']])
})

it('the same key counts again after another key, or a moment later', async () => {
  render(<Moving />)
  button('First').focus()
  await userEvent.keyboard('{Enter}{Shift}{Enter}')
  expect(pressed.mock.calls).toEqual([['First'], ['Second']])
  later(600)
  button('Third').focus()
  await userEvent.keyboard('{Enter}')
  expect(pressed).toHaveBeenLastCalledWith('Third')
})
