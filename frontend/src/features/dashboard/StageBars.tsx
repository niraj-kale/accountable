import type { OpenStage, StageName } from '../../api/types'
import { STAGE_FILL } from '../../components/labels'
import { Panel } from '../../components/Panel'
import { plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { FigureTable } from './FigureTable'

/** Behind the part that's expected. */
const PALE: Partial<Record<StageName, string>> = {
  New: 'bg-green-pale',
  Qualified: 'bg-marigold-pale',
  Proposal: 'bg-coral-pale',
  Negotiation: 'bg-cerulean-pale',
}

/** Each stage's value, with the part of it that's expected in a stronger color. */
export function StageBars({ stages }: { stages: OpenStage[] }) {
  const most = Math.max(...stages.map((stage) => stage.value), 1)
  return (
    <Panel title="Open pipeline by stage" className="flex flex-col">
      <FigureTable
        name="Open pipeline by stage"
        columns={['Stage', 'Value', 'Expected revenue', 'Deals']}
        rows={stages.map((s) => [s.stage, formatMoney(s.value), formatMoney(s.expected), s.count])}
      />
      <div aria-hidden className="mt-2 flex flex-1 flex-col justify-between gap-5">
        {stages.map(({ stage, value, expected, count }) => (
          <div key={stage}>
            <div className="flex items-baseline justify-between gap-3">
              <span>{stage}</span>
              <span className="figures font-semibold">{formatMoney(value)}</span>
            </div>
            <div className="my-1.5 h-3">
              <div
                className={`h-full overflow-hidden rounded-r-sm ${PALE[stage]}`}
                style={{ width: `${(100 * value) / most}%` }}
              >
                <div
                  className={`h-full ${STAGE_FILL[stage]}`}
                  style={{ width: `${value ? (100 * expected) / value : 0}%` }}
                />
              </div>
            </div>
            <p className="text-small text-quiet">
              <span className="figures">{formatMoney(expected)}</span> expected from {plural(count, 'deal')}
            </p>
          </div>
        ))}
      </div>
    </Panel>
  )
}
