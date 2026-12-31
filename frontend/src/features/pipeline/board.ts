/** Moves and totals on the board, with the same rules as the backend's pipeline.py. */
import type { Deal, Stage, StageName } from '../../api/types'
import { expectedRevenue } from '../../lib/money'

export interface Move {
  dealId: number
  toStage: StageName
  /** The deal it goes just before, or null for the end of the column. */
  beforeId: number | null
}

export interface Totals {
  count: number
  value: number
  expected: number
}

export type Columns = Record<StageName, Deal[]>

/** Each stage's deals, from the top of the column down. */
export function columns(deals: Deal[], stages: Stage[]): Columns {
  const all = Object.fromEntries(stages.map((stage) => [stage.name, [] as Deal[]])) as Columns
  for (const deal of deals) all[deal.stage].push(deal)
  for (const column of Object.values(all)) column.sort((a, b) => a.position - b.position || a.id - b.id)
  return all
}

export function applyMove(deals: Deal[], move: Move, stages: Stage[], today: string): Deal[] {
  const stage = stages.find((s) => s.name === move.toStage)!
  return deals.map((deal) => {
    if (deal.id !== move.dealId) return deal
    const moved = { ...deal, position: placeFor(deals, move, stages) }
    if (deal.stage === stage.name) return moved
    const close_date = stage.open ? deal.close_date : today
    return {
      ...moved,
      stage: stage.name,
      probability: stage.probability,
      close_date,
      late: stage.open && close_date !== null && close_date < today,
    }
  })
}

function placeFor(deals: Deal[], { dealId, toStage, beforeId }: Move, stages: Stage[]): number {
  const column = columns(deals, stages)[toStage].filter((deal) => deal.id !== dealId)
  const index = column.findIndex((deal) => deal.id === beforeId)
  const last = column.at(-1)
  if (index === -1) return last ? last.position + 1 : 0
  const below = column[index]!.position
  const above = column[index - 1]?.position
  return above === undefined ? below - 1 : (above + below) / 2
}

export function totals(deals: Deal[]): Totals {
  return {
    count: deals.length,
    value: deals.reduce((sum, deal) => sum + (deal.value ?? 0), 0),
    expected: expectedRevenue(deals),
  }
}

export function openTotals(deals: Deal[], stages: Stage[]): Totals {
  const open = new Set(stages.filter((stage) => stage.open).map((stage) => stage.name))
  return totals(deals.filter((deal) => open.has(deal.stage)))
}
