import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MetaProvider } from '../../components/Shell'
import { LogActivity } from './ActivityForm'

let sent: Record<string, unknown>[]
let refuse: boolean

beforeEach(() => {
  sent = []
  refuse = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body))
      sent.push(body)
      const reply = refuse
        ? { message: 'Check the highlighted fields.', fields: { happened_on: 'Use today or an earlier date.' } }
        : { ...body, kind: 'activity', id: 1 }
      return new Response(JSON.stringify(reply), {
        status: refuse ? 422 : 201,
        headers: { 'content-type': 'application/json' },
      })
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let startNextDay: (today: string) => void

function App({ firstDay }: { firstDay: string }) {
  const [today, setToday] = useState(firstDay)
  useEffect(() => {
    startNextDay = setToday
  }, [])
  return (
    <MetaProvider value={{ today, stages: [] }}>
      <LogActivity on={{ contact_id: 7 }} />
    </MetaProvider>
  )
}

function show(today = '2026-10-29') {
  const page = (
    <QueryClientProvider client={new QueryClient()}>
      <App firstDay={today} />
    </QueryClientProvider>
  )
  const router = createMemoryRouter([
    { path: '/', element: page },
    { path: '/deals', element: <p>Another page</p> },
  ])
  render(<RouterProvider router={router} />)
  return { user: userEvent.setup(), router }
}

const what = () => screen.getByRole('textbox', { name: /^What happened/ })
const nextStep = () => screen.queryByRole('textbox', { name: /^Next step/ })
const date = (name: RegExp) =>
  within(screen.getByRole('group', { name }))
    .getAllByRole('spinbutton')
    .map((part) => part.textContent)
    .join('/')

it.each([
  ['Tomorrow', '10/30/2026'],
  ['In 3 days', '11/1/2026'],
  ['Next week', '11/5/2026'],
])('%s sets the follow-up date, across the end of a month', async (name, expected) => {
  const { user } = show()
  await user.click(screen.getByRole('button', { name }))
  expect(date(/^Follow-up date/)).toBe(expected)
  expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
})

const followUpParts = () => within(screen.getByRole('group', { name: /^Follow-up date/ })).getAllByRole('spinbutton')

it('Tomorrow finishes a half-typed date, with no message about it', async () => {
  const { user } = show()
  await user.click(followUpParts()[0]!)
  await user.keyboard('12')
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  // Long enough for the date to be checked
  await act(() => new Promise((next) => setTimeout(next, 50)))
  expect(date(/^Follow-up date/)).toBe('10/30/2026')
  expect(screen.queryByText('Finish the date, or clear it.')).not.toBeInTheDocument()
})

it('Tomorrow puts back a part that was deleted, even when the date is the same', async () => {
  const { user } = show('2026-10-05')
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  await user.click(followUpParts()[1]!)
  await user.keyboard('{Backspace}')
  expect(date(/^Follow-up date/)).toBe('10/dd/2026')
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  expect(date(/^Follow-up date/)).toBe('10/6/2026')
})

it('a page left open overnight logs on the new day, and keeps what was typed', async () => {
  const { user } = show('2026-10-31')
  await user.type(what(), 'Agreed the price')
  act(() => startNextDay('2026-11-01'))
  expect(date(/^Date/)).toBe('11/1/2026')
  expect(what()).toHaveValue('Agreed the price')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({ happened_on: '2026-11-01', description: 'Agreed the price' })
})

it('a date chosen by hand stays when a new day starts', async () => {
  const { user } = show('2026-10-31')
  await user.click(within(screen.getByRole('group', { name: /^Date/ })).getAllByRole('spinbutton')[1]!)
  await user.keyboard('{ArrowDown}')
  expect(date(/^Date/)).toBe('10/30/2026')
  act(() => startNextDay('2026-11-01'))
  expect(date(/^Date/)).toBe('10/30/2026')
})

it('Next step appears with a follow-up date, and goes with it', async () => {
  const { user } = show()
  expect(nextStep()).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  await user.type(nextStep()!, 'Send the quote')
  await user.click(screen.getByRole('button', { name: 'Clear follow-up date' }))
  expect(nextStep()).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  expect(nextStep()).toHaveValue('')
})

it('logs a call with a follow-up, then is ready for the next one', async () => {
  const { user } = show()
  await user.type(what(), 'Agreed the new price')
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
  await user.type(nextStep()!, 'Send the quote')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  await waitFor(() => expect(what()).toHaveValue(''))
  expect(sent).toEqual([
    {
      contact_id: 7,
      type: 'Call',
      description: 'Agreed the new price',
      happened_on: '2026-10-29',
      follow_up_on: '2026-10-30',
      next_step: 'Send the quote',
    },
  ])
  expect(nextStep()).not.toBeInTheDocument()
})

it('the second half of a double click does nothing once the first has saved', async () => {
  const { user } = show()
  await user.type(what(), 'Agreed the new price')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  await waitFor(() => expect(what()).toHaveValue(''))
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  expect(sent).toHaveLength(1)
})

it('quick clicks do nothing more once the first has saved, however many there are', async () => {
  const { user } = show()
  // The clock the presses are timed by is moved on, without waiting.
  let skipped = 0
  const now = performance.now.bind(performance)
  vi.spyOn(performance, 'now').mockImplementation(() => now() + skipped)
  const clickAfter = async (wait: number) => {
    skipped += wait
    await user.click(await screen.findByRole('button', { name: 'Log call' }))
  }
  await user.type(what(), 'Agreed the new price')
  for (const wait of [0, 250, 250, 250, 250]) await clickAfter(wait)
  expect(sent).toHaveLength(1)
  // After a pause, the reply says what's missing again
  await clickAfter(600)
  await waitFor(() => expect(sent).toHaveLength(2))
})

it('another activity can be logged straight after the last', async () => {
  const { user } = show()
  for (const text of ['First', 'Second']) {
    await user.type(what(), text)
    await user.click(screen.getByRole('button', { name: 'Log call' }))
    await waitFor(() => expect(what()).toHaveValue(''))
  }
  expect(sent.map(({ description }) => description)).toEqual(['First', 'Second'])
})

it('an empty form is still sent, so the reply can say what is missing', async () => {
  const { user } = show()
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  await waitFor(() => expect(sent).toHaveLength(1))
})

it('the button says what will be logged', async () => {
  const { user } = show()
  await user.click(screen.getByRole('radio', { name: 'Email' }))
  await user.type(what(), 'Sent the brochure')
  await user.click(screen.getByRole('button', { name: 'Log email' }))
  await waitFor(() => expect(sent[0]).toMatchObject({ type: 'Email', follow_up_on: null }))
})

it('a failed save keeps the text and says why', async () => {
  refuse = true
  const { user } = show()
  await user.type(what(), 'Agreed the new price')
  await user.click(screen.getByRole('button', { name: 'Log call' }))
  expect(await screen.findByText('Use today or an earlier date.')).toBeInTheDocument()
  expect(what()).toHaveValue('Agreed the new price')
})

it('leaving the page with text typed asks first', async () => {
  const { user, router } = show()
  await user.type(what(), 'Agreed')
  await router.navigate('/deals')
  await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(what()).toHaveValue('Agreed')
  await router.navigate('/deals')
  await user.click(await screen.findByRole('button', { name: 'Leave without saving' }))
  expect(await screen.findByText('Another page')).toBeInTheDocument()
})

it('leaving with nothing typed does not ask', async () => {
  const { user, router } = show()
  await user.click(screen.getByRole('radio', { name: 'Note' }))
  await router.navigate('/deals')
  expect(await screen.findByText('Another page')).toBeInTheDocument()
})
