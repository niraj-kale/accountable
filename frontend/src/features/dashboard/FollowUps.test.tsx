import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FollowUp } from '../../api/types'
import { useDoneFollowUps } from './FollowUps'

const followUp = (id: number): FollowUp => ({
  id,
  on: '2026-10-12',
  group: 'Overdue',
  what: `Call number ${id}`,
  contact_id: 7,
  deal_id: null,
  name: 'Maria Lopez',
  organization_name: null,
})
const [first, second] = [followUp(1), followUp(2)]

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } })),
  )
})
afterEach(() => vi.unstubAllGlobals())

async function markFirstDone() {
  const client = new QueryClient()
  const { result, rerender } = renderHook(({ loaded }) => useDoneFollowUps(loaded), {
    initialProps: { loaded: [first, second] },
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await act(async () => result.current.markDone(first))
  return {
    shown: () => result.current.followUps.map(({ id }) => id),
    load: (loaded: FollowUp[]) => rerender({ loaded }),
  }
}

it('a follow-up marked done stays off the list until a new list comes without it', async () => {
  const { shown, load } = await markFirstDone()
  expect(shown()).toEqual([2])
  load([{ ...first }, second])
  expect(shown()).toEqual([2])
})

it('a follow-up opened again somewhere else comes back', async () => {
  const { shown, load } = await markFirstDone()
  load([second])
  load([first, second])
  expect(shown()).toEqual([1, 2])
})
