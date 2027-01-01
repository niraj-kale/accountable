import { useState } from 'react'
import { messageOf, request } from '../../api/client'
import { useDeal, useRefresh } from '../../api/hooks'
import type { Deal, SavedDeal, StageName } from '../../api/types'
import { Details, TextLink } from '../../components/Details'
import { Label, Late, STAGE_FILL } from '../../components/labels'
import { say, sayProblem } from '../../components/messages'
import { RecordPage } from '../../components/RecordPage'
import { useMeta } from '../../components/Shell'
import { formatDate } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { Timeline } from '../activities/Timeline'
import { DealForm } from './DealForm'
import { customerNews } from './news'

export function DealPage() {
  return (
    <RecordPage
      kind="deal"
      useRecord={useDeal}
      labels={(deal) => (
        <>
          <Label name={deal.stage} />
          {deal.late && <Late />}
        </>
      )}
      form={(deal, onClose) => <DealForm deal={deal} onClose={onClose} />}
    >
      {(deal) => (
        <>
          <StageChoice deal={deal} />
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3.5">
            <Details
              items={[
                ['Value', deal.value === null ? null : <span className="figures">{formatMoney(deal.value)}</span>],
                ['Probability', <span className="figures">{deal.probability}%</span>],
                ['Close date', deal.close_date && <span className="figures">{formatDate(deal.close_date)}</span>],
                [
                  'Organization',
                  deal.organization_id && (
                    <TextLink to={`/organizations/${deal.organization_id}`}>{deal.organization_name}</TextLink>
                  ),
                ],
                [
                  'Main contact',
                  deal.main_contact_id && (
                    <TextLink to={`/contacts/${deal.main_contact_id}`}>{deal.main_contact_name}</TextLink>
                  ),
                ],
              ]}
            />
            <Timeline kind="deal" id={deal.id} />
          </div>
        </>
      )}
    </RecordPage>
  )
}

/** Buttons rather than a list, because arrow keys would pass through Won on the way to Lost. */
function StageChoice({ deal }: { deal: Deal }) {
  const { stages } = useMeta()
  const refresh = useRefresh()
  const [saving, setSaving] = useState<StageName | null>(null)
  const current = saving ?? deal.stage

  const change = async (stage: StageName) => {
    if (saving || stage === deal.stage) return
    setSaving(stage)
    try {
      const saved = await request<SavedDeal>('PATCH', `/deals/${deal.id}`, { stage })
      const closed = stage === 'Won' || stage === 'Lost'
      say(`${deal.name} ${closed ? stage.toLowerCase() : `moved to ${stage}`}.${customerNews(saved)}`)
      await refresh()
    } catch (error) {
      sayProblem(messageOf(error))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div role="group" aria-label="Stage" className="mb-3.5 grid grid-cols-6 gap-1 rounded-panel bg-panel p-1.5">
      {stages.map(({ name }) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === current}
          onClick={() => void change(name)}
          className="flex items-center justify-center gap-2 rounded-control py-2 font-medium text-quiet transition-colors hover:bg-page hover:text-ink aria-pressed:bg-well aria-pressed:font-semibold aria-pressed:text-ink"
        >
          <span aria-hidden className={`size-2.5 rounded-xs ${STAGE_FILL[name]}`} />
          {name}
        </button>
      ))}
    </div>
  )
}
