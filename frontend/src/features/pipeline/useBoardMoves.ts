import { notifyManager, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { messageOf, request } from '../../api/client'
import { useRefresh } from '../../api/hooks'
import type { Deal, SavedDeal, Stage } from '../../api/types'
import { applyMove, type Move } from './board.ts'

interface Handlers {
  onSaved: (saved: SavedDeal, move: Move) => void
  onFailed: (message: string) => void
}

/** A change the list from the backend doesn't have yet. */
interface Pending {
  key: number
  /** The deal as the backend saved it, once it has replied. */
  saved?: Deal
  move?: Move
}

/**
 * Shows each move at once and saves it behind the scenes, one at a time and in order.
 *
 * Moves wait here, in React state, until a newly loaded list includes them. Putting them straight
 * into Query's cache updates the screen a moment late, and a dropped card flashes back.
 */
export function useBoardMoves(loaded: Deal[], stages: Stage[], today: string, handlers: Handlers) {
  const [pending, setPending] = useState<Pending[]>([])
  const client = useQueryClient()
  const refresh = useRefresh()
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })
  const work = useRef({ queue: Promise.resolve(), nextKey: 1, unsaved: 0 })

  const deals = useMemo(
    () =>
      pending.reduce((shown, { saved, move }) => {
        if (saved) return shown.map((deal) => (deal.id === saved.id ? saved : deal))
        return move ? applyMove(shown, move, stages, today) : shown
      }, loaded),
    [loaded, pending, stages, today],
  )

  /** Sends one change after all those before it, then loads the list again once none are left. */
  const send = useCallback(
    (change: Pending, save: () => Promise<Deal>) => {
      const { current } = work
      current.unsaved += 1
      setPending((list) => [...list, change])
      current.queue = current.queue.then(async () => {
        try {
          const saved = await save()
          setPending((list) => list.map((item) => (item.key === change.key ? { key: item.key, saved } : item)))
        } catch (error) {
          setPending((list) => list.filter((item) => item.key !== change.key))
          latest.current.onFailed(messageOf(error))
        }
        current.unsaved -= 1
        if (current.unsaved > 0) return
        const done = current.nextKey
        void refresh().then(() => {
          // If the list couldn't be loaded again, what was saved stays on top of the old one.
          if (client.getQueryState(['deals'])?.isInvalidated) return
          // Query shows the new list through this same queue, so the list arrives first.
          notifyManager.schedule(() => setPending((list) => list.filter((item) => item.key >= done || !item.saved)))
        })
      })
    },
    [client, refresh],
  )

  const move = useCallback(
    (wanted: Move) => {
      send({ key: work.current.nextKey++, move: wanted }, async () => {
        const saved = await request<SavedDeal>('POST', `/deals/${wanted.dealId}/move`, {
          stage: wanted.toStage,
          before_id: wanted.beforeId,
        })
        latest.current.onSaved(saved, wanted)
        return saved.deal
      })
    },
    [send],
  )

  const undo = useCallback(
    (dealId: number, stageChangeId: number) => {
      send({ key: work.current.nextKey++ }, () =>
        request<Deal>('POST', `/deals/${dealId}/undo-move`, { stage_change_id: stageChangeId }),
      )
    },
    [send],
  )

  return { deals, move, undo }
}
