import type { DraggableProvided } from '@hello-pangea/dnd'
import { memo, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import type { Deal } from '../../api/types'
import { Late } from '../../components/labels'
import { formatDate } from '../../lib/format'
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
      // The drag handle says these too. Written out, they can be checked.
      role="button"
      tabIndex={0}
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
      <span className="flex shrink-0 items-center gap-1.5">
        <span
          title={deal.organization_name ?? undefined}
          className="mr-auto truncate text-small leading-[1.35] text-quiet"
        >
          {deal.organization_name ?? 'No organization'}
        </span>
        {deal.late && <Late />}
        <span className="figures text-small leading-[1.35]">{deal.probability}%</span>
      </span>
      <span className="figures mt-auto flex justify-between gap-1.5 text-small whitespace-nowrap">
        <b title={value} className="truncate font-semibold">
          {value}
        </b>
        <span className={`self-end text-mini ${deal.late ? 'font-semibold text-raspberry-deep' : ''}`}>
          {deal.close_date ? formatDate(deal.close_date) : 'No date'}
        </span>
      </span>
    </div>
  )
})
