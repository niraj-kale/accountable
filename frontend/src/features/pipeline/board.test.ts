import { describe, expect, it } from 'vitest'
import type { Deal, Stage, StageName } from '../../api/types'
import { applyMove, columns, openTotals, totals } from './board.ts'

const TODAY = '2026-10-15'
const STAGES: Stage[] = [
  { name: 'New', probability: 10, open: true },
  { name: 'Qualified', probability: 25, open: true },
  { name: 'Proposal', probability: 50, open: true },
  { name: 'Negotiation', probability: 75, open: true },
  { name: 'Won', probability: 100, open: false },
  { name: 'Lost', probability: 0, open: false },
]

let nextId = 1
function deal(name: string, stage: StageName, position: number, more: Partial<Deal> = {}): Deal {
  const probability = STAGES.find((s) => s.name === stage)!.probability
  return {
    id: nextId++,
    name,
    stage,
    position,
    probability,
    value: 1000,
    close_date: null,
    late: false,
    added_by: null,
    changed_by: null,
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
    ...more,
  }
}

function board() {
  const deals = [
    deal('A', 'New', 0),
    deal('B', 'New', 1),
    deal('C', 'New', 2),
    deal('X', 'Proposal', 0),
    deal('Y', 'Proposal', 1),
  ]
  const id = (name: string) => deals.find((d) => d.name === name)!.id
  const move = (name: string, toStage: StageName, before: string | null) =>
    applyMove(deals, { dealId: id(name), toStage, beforeId: before && id(before) ? id(before) : null }, STAGES, TODAY)
  return { deals, id, move }
}

const names = (deals: Deal[], stage: StageName) => {
  const column = columns(deals, STAGES)[stage]
  return column.map((d) => d.name).join('')
}

describe('where a card lands', () => {
  it.each([
    ['A', 'C', 'BAC'],
    ['A', null, 'BCA'],
    ['C', 'A', 'CAB'],
    ['B', 'C', 'ABC'],
  ])('%s goes before %s in its own column', (card, before, expected) => {
    expect(names(board().move(card, 'New', before), 'New')).toBe(expected)
  })

  it.each([
    ['X', 'AXY'],
    ['Y', 'XAY'],
    [null, 'XYA'],
  ])('another column, before %s', (before, expected) => {
    const after = board().move('A', 'Proposal', before)
    expect(names(after, 'Proposal')).toBe(expected)
    expect(names(after, 'New')).toBe('BC')
  })

  it('an empty column', () => {
    expect(names(board().move('A', 'Lost', null), 'Lost')).toBe('A')
  })

  it('leaves the original list alone', () => {
    const { deals, move } = board()
    const before = structuredClone(deals)
    move('A', 'Won', null)
    expect(deals).toEqual(before)
  })

  it('a deal that is no longer there changes nothing', () => {
    const { deals } = board()
    expect(applyMove(deals, { dealId: 999, toStage: 'Won', beforeId: null }, STAGES, TODAY)).toEqual(deals)
  })

  it('cards in the same place keep one order', () => {
    const same = [deal('B', 'New', 1, { id: 902 }), deal('A', 'New', 1, { id: 901 })]
    expect(names(same, 'New')).toBe('AB')
  })
})

describe('what a move changes', () => {
  const moved = (from: Partial<Deal>, stage: StageName, toStage: StageName) => {
    const card = deal('A', stage, 0, from)
    return applyMove([card], { dealId: card.id, toStage, beforeId: null }, STAGES, TODAY)[0]!
  }

  it("takes the new stage's probability", () => {
    expect(moved({ probability: 40 }, 'Qualified', 'Proposal').probability).toBe(50)
  })

  it('keeps a probability set by hand within its column', () => {
    expect(moved({ probability: 40 }, 'Qualified', 'Qualified').probability).toBe(40)
  })

  it.each(['Won', 'Lost'] as const)('closes today when %s, and is no longer late', (stage) => {
    expect(moved({ close_date: '2026-10-01', late: true }, 'Proposal', stage)).toMatchObject({
      close_date: TODAY,
      late: false,
    })
  })

  it('keeps its close date when it goes back to an open stage, and may be late', () => {
    expect(moved({ close_date: '2026-10-14' }, 'Won', 'Proposal')).toMatchObject({
      close_date: '2026-10-14',
      late: true,
    })
    expect(moved({ close_date: TODAY }, 'Won', 'Proposal')).toMatchObject({ close_date: TODAY, late: false })
  })
})

describe('totals', () => {
  const deals = [
    deal('A', 'New', 0, { value: 1005 }),
    deal('B', 'Proposal', 0, { value: 2000 }),
    deal('C', 'Proposal', 1, { value: null }),
    deal('D', 'Won', 0, { value: 500 }),
    deal('E', 'Lost', 0, { value: 700 }),
  ]

  it('a column has its own', () => {
    expect(totals(columns(deals, STAGES).Proposal)).toEqual({ count: 2, value: 2000, expected: 1000 })
    expect(totals(columns(deals, STAGES).Won)).toEqual({ count: 1, value: 500, expected: 500 })
    expect(totals([])).toEqual({ count: 0, value: 0, expected: 0 })
  })

  it('the board counts only open deals', () => {
    expect(openTotals(deals, STAGES)).toEqual({ count: 3, value: 3005, expected: 1101 })
  })
})
