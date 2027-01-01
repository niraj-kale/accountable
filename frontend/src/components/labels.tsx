import { Clock } from 'lucide-react'
import type { StageName, Status } from '../api/types'

/** A stage has the same color on every screen: the exact brand color for shapes and charts. */
export const STAGE_FILL: Record<StageName, string> = {
  New: 'bg-green',
  Qualified: 'bg-marigold',
  Proposal: 'bg-coral',
  Negotiation: 'bg-cerulean',
  Won: 'bg-ink',
  Lost: 'bg-mist',
}

/** Behind small text, where Cerulean has to be darker. */
const LABEL: Record<StageName | Status | 'Overdue', string> = {
  New: 'bg-green text-midnight',
  Lead: 'bg-green text-midnight',
  Qualified: 'bg-marigold text-midnight',
  Proposal: 'bg-coral text-midnight',
  Negotiation: 'bg-cerulean-deep text-white',
  Won: 'bg-ink text-on-ink',
  Customer: 'bg-ink text-on-ink',
  Lost: 'bg-mist text-ink',
  Overdue: 'bg-raspberry-deep text-white',
}

export function Label({ name }: { name: StageName | Status | 'Overdue' }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-mini font-semibold whitespace-nowrap ${LABEL[name]}`}>
      {name}
    </span>
  )
}

export function Late() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-raspberry-deep px-1.5 py-0.5 text-mini leading-none font-semibold whitespace-nowrap text-white">
      <Clock size={11} aria-hidden />
      Late
    </span>
  )
}
