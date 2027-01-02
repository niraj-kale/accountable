import { Plus, SquareKanban } from 'lucide-react'
import { useState } from 'react'
import { useDeals } from '../../api/hooks'
import type { Deal, StageName } from '../../api/types'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { LoadError } from '../../components/LoadError'
import { sayProblem, sayWithUndo } from '../../components/messages'
import { Page, PageHeading } from '../../components/Page'
import { useMeta } from '../../components/Shell'
import { formatMoney } from '../../lib/money'
import { DealForm } from '../deals/DealForm'
import { customerNews } from '../deals/news'
import { Board } from './Board.tsx'
import { openTotals } from './board.ts'
import { useBoardMoves } from './useBoardMoves'

export function PipelinePage() {
  const deals = useDeals()
  return (
    <Page title="Pipeline">
      {deals.data ? (
        <Pipeline loaded={deals.data} />
      ) : (
        deals.isError && <LoadError error={deals.error} retry={() => void deals.refetch()} />
      )}
    </Page>
  )
}

function Pipeline({ loaded }: { loaded: Deal[] }) {
  const { stages, today } = useMeta()
  const { deals, move, undo } = useBoardMoves(loaded, stages, today, {
    onSaved: (saved) => {
      const { deal, stage_change_id } = saved
      if (stage_change_id === null || (deal.stage !== 'Won' && deal.stage !== 'Lost')) return
      sayWithUndo(`${deal.name} ${deal.stage.toLowerCase()}.${customerNews(saved)}`, () =>
        undo(deal.id, stage_change_id),
      )
    },
    onFailed: sayProblem,
  })
  const [addingAt, setAddingAt] = useState<StageName | null>(null)
  const open = openTotals(deals, stages)
  const form = addingAt && <DealForm start={{ stage: addingAt }} onClose={() => setAddingAt(null)} />

  if (deals.length === 0) {
    return (
      <>
        <PageHeading title="Pipeline" />
        <EmptyState
          Icon={SquareKanban}
          title="No deals yet"
          text="Your deals will appear here as cards, in a column for each stage, from New to Won or Lost."
          action="Add deal"
          onAdd={() => setAddingAt(stages[0]!.name)}
        />
        {form}
      </>
    )
  }
  // The screen, less the top bar and the space above the page.
  return (
    <div className="-mb-6.5 flex h-[calc(100vh-5.125rem)] min-h-140 flex-col pb-4">
      <PageHeading title="Pipeline">
        <dl className="flex gap-8 text-right">
          <Figure name="Open pipeline" value={open.value} />
          <Figure name="Expected revenue" value={open.expected} />
        </dl>
        <Button look="main" onClick={() => setAddingAt(stages[0]!.name)}>
          <Plus size={16} aria-hidden />
          Add deal
        </Button>
      </PageHeading>
      <Board deals={deals} stages={stages} onMove={move} onAdd={setAddingAt} />
      {form}
    </div>
  )
}

function Figure({ name, value }: { name: string; value: number }) {
  return (
    <div>
      <dt className="text-small text-quiet">{name}</dt>
      <dd className="figures text-large leading-tight font-semibold">{formatMoney(value)}</dd>
    </div>
  )
}
