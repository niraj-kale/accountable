import type { DraggableProvided } from '@hello-pangea/dnd'
import { memo, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import type { Deal } from '../../api/types'
import { useMeta } from '../../components/Shell'
import { Late } from '../../components/labels'
import { formatDate, formatShortDate } from '../../lib/format'
import { formatMoney } from '../../lib/money'

export const CARD_HEIGHT = 80
export const CARD_GAP = 6

interface Props {
  deal: Deal
  provided: DraggableProvided
  /** Being dragged, or settling after a drop. */
  lifted?: boolean
  settling?: boolean
  /** Its place in a long column that only draws the cards in view. */
  top?: number
}

export const DealCard = memo(function DealCard({ deal, provided, lifted = false, settling = false, top }: Props) {
  const navigate = useNavigate()
  const { today } = useMeta()
  const value = deal.value === null ? 'No value' : formatMoney(deal.value)
  const open = () => navigate(`/deals/${deal.id}`)
  const style: CSSProperties = {
    height: CARD_HEIGHT,
    marginBottom: CARD_GAP,
    ...(top === undefined ? {} : { position: 'absolute', top, left: 0, right: 0 }),
    ...provided.draggableProps.style,
    // The library's own settling takes up to half a second, and nothing is saved until it ends.
    ...(settling ? { transitionDuration: '20ms' } : {}),
  }
  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      style={style}
      data-deal={deal.id}
      onClick={(event) => {
        if (!event.defaultPrevented) open()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.defaultPrevented) open()
      }}
      className={`flex cursor-grab flex-col rounded-card bg-panel px-2.5 py-2 select-none -outline-offset-2 ${lifted ? 'shadow-lifted' : 'hover:shadow-lifted'}`}
    >
      <strong title={deal.name} className="shrink-0 truncate leading-[1.3] font-semibold">
        {deal.name}
      </strong>
      <span className="flex shrink-0 items-center justify-between gap-1.5">
        <span title={deal.organization_name ?? undefined} className="truncate text-small leading-[1.35] text-quiet">
          {deal.organization_name ?? 'No organization'}
        </span>
        {deal.late && <Late />}
      </span>
      <span className="figures mt-auto grid whitespace-nowrap grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center text-small">
        <b title={value} className="truncate font-semibold">
          {value}
        </b>
        <span className="px-1">{deal.probability}%</span>
        <span
          title={deal.close_date ? formatDate(deal.close_date) : undefined}
          className={`justify-self-end ${deal.late ? 'font-semibold text-raspberry-deep' : ''}`}
        >
          {deal.close_date ? formatShortDate(deal.close_date, today) : 'No date'}
        </span>
      </span>
    </div>
  )
})
