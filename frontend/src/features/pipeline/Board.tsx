/** The only file that uses the drag library, so it can be replaced. */
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DraggableChildrenFn,
  type DragStart,
  type DragUpdate,
  type DropResult,
  type ResponderProvided,
} from '@hello-pangea/dnd'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Plus } from 'lucide-react'
import { memo, useMemo, useRef, useState } from 'react'
import type { Deal, Stage, StageName } from '../../api/types'
import { IconButton } from '../../components/Button'
import { STAGE_FILL } from '../../components/labels'
import { formatMoney } from '../../lib/money'
import { columns, totals, type Columns, type Move } from './board.ts'
import { CARD_GAP, CARD_HEIGHT, DealCard } from './DealCard'

const INSTRUCTIONS =
  'Press Enter to open this deal. To move it, press Space to pick it up, use the arrow keys, then press Space again to drop it or Escape to put it back.'

interface Props {
  deals: Deal[]
  stages: Stage[]
  onMove: (move: Move) => void
  /** Has to stay the same function between renders, or every column is drawn again. */
  onAdd: (stage: StageName) => void
}

export function Board({ deals, stages, onMove, onAdd }: Props) {
  // While a card is being dragged, the board stays as it was even if new records arrive.
  const [held, setHeld] = useState<Deal[] | null>(null)
  const shown = held ?? deals
  const cards = useColumns(shown, stages)

  const nameOf = (id: string) => shown.find((deal) => String(deal.id) === id)?.name ?? 'The deal'
  const place = (stage: string, index: number) => `${stage}, place ${index + 1}`

  const onDragStart = (start: DragStart, { announce }: ResponderProvided) => {
    announce(`Picked up ${nameOf(start.draggableId)} in ${place(start.source.droppableId, start.source.index)}.`)
  }
  const onDragUpdate = ({ draggableId, destination }: DragUpdate, { announce }: ResponderProvided) => {
    announce(
      destination
        ? `${nameOf(draggableId)} is over ${place(destination.droppableId, destination.index)}.`
        : `${nameOf(draggableId)} isn't over a column.`,
    )
  }
  const onDragEnd = ({ draggableId, source, destination }: DropResult, { announce }: ResponderProvided) => {
    setHeld(null)
    const stayed = destination?.droppableId === source.droppableId && destination.index === source.index
    if (!destination || stayed) {
      announce(`${nameOf(draggableId)} is back where it was.`)
      return
    }
    const dealId = Number(draggableId)
    const toStage = destination.droppableId as StageName
    const others = cards[toStage].filter((deal) => deal.id !== dealId)
    announce(`${nameOf(draggableId)} is now in ${place(toStage, destination.index)}.`)
    onMove({ dealId, toStage, beforeId: others[destination.index]?.id ?? null })
  }

  return (
    <DragDropContext
      dragHandleUsageInstructions={INSTRUCTIONS}
      onBeforeCapture={() => setHeld(deals)}
      onDragStart={onDragStart}
      onDragUpdate={onDragUpdate}
      onDragEnd={onDragEnd}
    >
      <div className="grid min-h-0 flex-1 grid-cols-6 gap-2.5">
        {stages.map((stage) => (
          <Column key={stage.name} stage={stage.name} deals={cards[stage.name]} onAdd={onAdd} />
        ))}
      </div>
    </DragDropContext>
  )
}

/** The columns, where one with the same cards as before is the same list, so it isn't drawn again. */
function useColumns(deals: Deal[], stages: Stage[]): Columns {
  const previous = useRef<Columns | null>(null)
  return useMemo(() => {
    const next = columns(deals, stages)
    for (const { name } of stages) {
      const before = previous.current?.[name]
      if (before?.length === next[name].length && before.every((deal, i) => deal === next[name][i])) next[name] = before
    }
    previous.current = next
    return next
  }, [deals, stages])
}

interface ColumnProps {
  stage: StageName
  deals: Deal[]
  onAdd: (stage: StageName) => void
}

const Column = memo(function Column({ stage, deals, onAdd }: ColumnProps) {
  const { count, value, expected } = totals(deals)
  const renderClone: DraggableChildrenFn = (provided, snapshot, rubric) => (
    <DealCard deal={deals[rubric.source.index]!} provided={provided} lifted settling={snapshot.isDropAnimating} />
  )
  return (
    <section aria-label={stage} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-panel bg-well">
      <header className="pt-3 pr-2 pb-2.5 pl-3">
        <h2 className="flex min-h-7 items-center gap-1.75 text-base">
          <i aria-hidden className={`size-2.75 shrink-0 rounded-sm ${STAGE_FILL[stage]}`} />
          {stage}
          <span className="figures mr-auto font-medium text-quiet">
            {count}
            <span className="sr-only"> {count === 1 ? 'deal' : 'deals'}</span>
          </span>
          <IconButton label={`Add deal in ${stage}`} onClick={() => onAdd(stage)}>
            <Plus size={17} aria-hidden />
          </IconButton>
        </h2>
        <p className="figures text-heading leading-snug font-semibold">{formatMoney(value)}</p>
        <p className="text-small text-quiet">
          <span className="figures">{formatMoney(expected)}</span> expected
        </p>
      </header>
      <Droppable droppableId={stage} mode="virtual" renderClone={renderClone}>
        {(provided, snapshot) => (
          // An extra blank row keeps the column long enough while a card is over it.
          <Cards
            deals={deals}
            rows={deals.length + (snapshot.isUsingPlaceholder ? 1 : 0)}
            innerRef={provided.innerRef}
            droppableProps={provided.droppableProps}
          />
        )}
      </Droppable>
    </section>
  )
})

interface CardsProps {
  deals: Deal[]
  rows: number
  innerRef: (element: HTMLElement | null) => void
  droppableProps: object
}

/** Draws only the cards in view, plus a few on either side. */
const Cards = memo(function Cards({ deals, rows, innerRef, droppableProps }: CardsProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const virtual = useVirtualizer({
    count: rows,
    getScrollElement: () => scroller.current,
    estimateSize: () => CARD_HEIGHT + CARD_GAP,
    getItemKey: (index) => deals[index]?.id ?? 'blank',
    overscan: 3,
  })
  return (
    <div
      ref={(element) => {
        scroller.current = element
        innerRef(element)
      }}
      {...droppableProps}
      className="min-h-0 flex-1 overflow-y-auto px-1.5 [scrollbar-width:none]"
    >
      <div className="relative" style={{ height: Math.max(virtual.getTotalSize(), CARD_HEIGHT) }}>
        {virtual.getVirtualItems().map((item) => {
          const deal = deals[item.index]
          return (
            deal && (
              <Draggable key={deal.id} draggableId={String(deal.id)} index={item.index}>
                {(provided) => <DealCard deal={deal} provided={provided} top={item.start} />}
              </Draggable>
            )
          )
        })}
      </div>
    </div>
  )
})
