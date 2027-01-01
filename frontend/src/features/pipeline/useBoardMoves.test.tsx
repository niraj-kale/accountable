import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { queryDefaults } from '../../api/client'
import { useDeals } from '../../api/hooks'
import type { Deal, Stage, StageName } from '../../api/types'
import { applyMove, columns } from './board.ts'
import { useBoardMoves } from './useBoardMoves'

const TODAY = '2026-10-15'
const STAGES: Stage[] = [
  { name: 'New', probability: 10, open: true },
  { name: 'Proposal', probability: 50, open: true },
  { name: 'Won', probability: 100, open: false },
  { name: 'Lost', probability: 0, open: false },
]

/** A backend with the same rules, whose replies wait until the test lets them go. */
let server: Deal[]
let waiting: {
  path: string
  body: Record<string, unknown>
  succeed: () => void
  fail: (status: number, message: string) => void
}[]
let changes: number

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  changes = 0
  waiting = []
  server = ['A', 'B', 'C', 'D'].map((name, i) => ({
    id: i + 1,
    name,
    stage: 'New',
    position: i,
    probability: 10,
    value: 100,
    close_date: null,
    late: false,
    added_by: null,
    changed_by: null,
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, options: RequestInit) => {
      if (options.method === 'GET') return Promise.resolve(json(server))
      const path = url.replace('/api', '')
      const body = JSON.parse(String(options.body))
      return new Promise((reply) => {
        waiting.push({
          path,
          body,
          succeed: () => {
            const id = Number(path.split('/')[2])
            const before = server.find((d) => d.id === id)!
            server = applyMove(server, { dealId: id, toStage: body.stage, beforeId: body.before_id }, STAGES, TODAY)
            const deal = server.find((d) => d.id === id)!
            const stage_change_id = before.stage === deal.stage ? null : ++changes
            reply(json({ deal, stage_change_id, new_customer: null }))
          },
          fail: (status, message) => reply(json({ message, fields: {} }, status)),
        })
      })
    }),
  )
})

afterEach(() => vi.unstubAllGlobals())

async function board() {
  const client = new QueryClient({ defaultOptions: queryDefaults })
  const seen: string[] = []
  const saved = vi.fn()
  const failed = vi.fn()
  const view = renderHook(
    () => {
      const saved_deals = useDeals()
      const moves = useBoardMoves(saved_deals.data ?? [], STAGES, TODAY, { onSaved: saved, onFailed: failed })
      const cards = columns(moves.deals, STAGES)
      const shown = STAGES.map((s) => cards[s.name].map((d) => d.name).join('')).join('|')
      if (seen.at(-1) !== shown) seen.push(shown)
      return { ...moves, shown }
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  )
  await waitFor(() => expect(view.result.current.shown).toBe('ABCD|||'))
  const move = (dealId: number, toStage: StageName, beforeId: number | null = null) =>
    act(() => view.result.current.move({ dealId, toStage, beforeId }))
  return { shown: () => view.result.current.shown, seen, saved, failed, move }
}

const settle = () => act(() => new Promise((done) => setTimeout(done, 30)))

it('the card moves at once and stays put when the save succeeds', async () => {
  const { shown, seen, saved, move } = await board()
  move(1, 'Proposal')
  expect(shown()).toBe('BCD|A||')
  await waitFor(() => expect(waiting).toHaveLength(1))
  expect(waiting[0]).toMatchObject({ path: '/deals/1/move', body: { stage: 'Proposal', before_id: null } })
  expect(saved).not.toHaveBeenCalled()
  await act(async () => waiting[0]!.succeed())
  await settle()
  expect(shown()).toBe('BCD|A||')
  expect(seen).toEqual(['|||', 'ABCD|||', 'BCD|A||'])
  expect(saved).toHaveBeenCalledOnce()
})

it('the card goes back when the save fails, and says why', async () => {
  const { shown, failed, move } = await board()
  move(1, 'Won')
  expect(shown()).toBe('BCD||A|')
  await waitFor(() => expect(waiting).toHaveLength(1))
  await act(async () => waiting[0]!.fail(409, 'That column has changed.'))
  await settle()
  expect(shown()).toBe('ABCD|||')
  expect(failed).toHaveBeenCalledWith('That column has changed.')
})

it('quick moves are sent one at a time, in order', async () => {
  const { shown, seen, move } = await board()
  move(1, 'Proposal')
  move(2, 'Proposal')
  move(3, 'Won')
  expect(shown()).toBe('D|AB|C|')
  for (const n of [1, 2, 3]) {
    await waitFor(() => expect(waiting).toHaveLength(n))
    await settle()
    expect(waiting).toHaveLength(n)
    expect(waiting[n - 1]!.path).toBe(`/deals/${n}/move`)
    await act(async () => waiting[n - 1]!.succeed())
  }
  await settle()
  expect(shown()).toBe('D|AB|C|')
  expect(seen.slice(2)).toEqual(['BCD|A||', 'CD|AB||', 'D|AB|C|'])
})

it('a failure in the middle undoes only that move', async () => {
  const { shown, move } = await board()
  move(1, 'Proposal')
  move(2, 'Proposal')
  move(3, 'Won')
  await waitFor(() => expect(waiting).toHaveLength(1))
  await act(async () => waiting[0]!.succeed())
  await waitFor(() => expect(waiting).toHaveLength(2))
  await act(async () => waiting[1]!.fail(409, 'No'))
  await waitFor(() => expect(waiting).toHaveLength(3))
  expect(shown()).toBe('BD|A|C|')
  await act(async () => waiting[2]!.succeed())
  await settle()
  expect(shown()).toBe('BD|A|C|')
})

it('the same card can be moved twice before the first move is saved', async () => {
  const { shown, seen, move } = await board()
  move(1, 'Proposal')
  move(1, 'Won')
  await waitFor(() => expect(waiting).toHaveLength(1))
  await act(async () => waiting[0]!.succeed())
  await waitFor(() => expect(waiting).toHaveLength(2))
  await act(async () => waiting[1]!.succeed())
  await settle()
  expect(shown()).toBe('BCD||A|')
  expect(seen.slice(2)).toEqual(['BCD|A||', 'BCD||A|'])
})
