import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { queryDefaults } from './client'
import { useDashboard, useMetaQuery } from './hooks'

let today: string
let asked: string[]

beforeEach(() => {
  vi.useFakeTimers()
  today = '2026-10-15'
  asked = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(url)
      const reply = url === '/api/meta' ? { today, stages: [] } : { late_count: today === '2026-10-15' ? 3 : 4 }
      return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } })
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Page() {
  const meta = useMetaQuery()
  const dashboard = useDashboard()
  return <p>{`${meta.data?.today}, ${dashboard.data?.late_count} late`}</p>
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

async function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: queryDefaults })}>
      <Page />
    </QueryClientProvider>,
  )
  await wait(50)
  expect(screen.getByText('2026-10-15, 3 late')).toBeInTheDocument()
}

// The window never being hidden is what matters here: Query notices one that was by itself.
it('a window left in view gets the new day, and its figures, when it is used again', async () => {
  await open()
  today = '2026-10-16'
  act(() => void window.dispatchEvent(new Event('focus')))
  await wait(50)
  expect(screen.getByText('2026-10-16, 4 late')).toBeInTheDocument()
})

it('a window that is never left gets the new day within a minute', async () => {
  await open()
  today = '2026-10-16'
  await wait(60_100)
  expect(screen.getByText('2026-10-16, 4 late')).toBeInTheDocument()
})

it('nothing else is loaded again while the day is the same', async () => {
  await open()
  act(() => void window.dispatchEvent(new Event('focus')))
  await wait(60_100)
  expect(asked.filter((url) => url === '/api/dashboard')).toHaveLength(1)
})
