import type { FunnelStage } from '../../api/types'
import { STAGE_FILL } from '../../components/labels'
import { Panel } from '../../components/Panel'
import { formatMoney } from '../../lib/money'
import { FigureTable } from './FigureTable'

export function Funnel({ stages }: { stages: FunnelStage[] }) {
  const all = stages[0]!.value
  return (
    <Panel title="Sales funnel" className="flex flex-1 flex-col">
      <p className="-mt-2 mb-4 text-small text-quiet">Value that reached each stage, over the last 12 months</p>
      <FigureTable
        name="Sales funnel"
        columns={['Stage', 'Value that reached it', 'Carried on from the stage before']}
        rows={stages.map((s) => [s.stage, formatMoney(s.value), s.carried_on === null ? '' : `${s.carried_on}%`])}
      />
      <div aria-hidden className="grid min-h-60 flex-1 gap-1">
        {stages.map(({ stage, value, carried_on }, place) => (
          <div key={stage} className="grid grid-cols-[6rem_minmax(0,1fr)_11rem] items-center gap-4">
            <span>{stage}</span>
            <div
              className={`mx-auto h-full max-h-14 min-h-9 rounded-md ${STAGE_FILL[stage]}`}
              style={{ width: `${all ? (100 * value) / all : 0}%` }}
            />
            <span className="text-right">
              <span className="figures block font-semibold">{formatMoney(value)}</span>
              <span className="block text-small text-quiet">
                {place === 0 ? 'All deals' : carried_on !== null && `${carried_on}% carried on`}
              </span>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
