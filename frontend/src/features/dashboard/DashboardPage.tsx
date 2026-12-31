import { LayoutDashboard } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useDashboard } from '../../api/hooks'
import type { Dashboard } from '../../api/types'
import { EmptyState } from '../../components/EmptyState'
import { LoadError } from '../../components/LoadError'
import { Page } from '../../components/Page'
import { Panel } from '../../components/Panel'
import { useMeta } from '../../components/Shell'
import { formatDate, formatLongDate, formatMonthAndYear } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { ContactForm } from '../contacts/ContactForm'
import { Figures } from './Figures'
import { FigureTable } from './FigureTable'
import { FollowUps, useDoneFollowUps } from './FollowUps'
import { Funnel } from './Funnel'
import { RecentActivity } from './RecentActivity'
import { sentence } from './sentence'
import { StageBars } from './StageBars'

// The chart library is as big as the rest of the app, so the other pages don't wait for it.
const RevenueChart = lazy(() => import('./RevenueChart'))
const DealsWonChart = lazy(() => import('./DealsWonChart'))

export function DashboardPage() {
  const dashboard = useDashboard()
  return (
    <Page title="Dashboard">
      {dashboard.data?.empty && <Empty />}
      {dashboard.data && !dashboard.data.empty && <DaySheet dashboard={dashboard.data} />}
      {!dashboard.data && dashboard.isError && (
        <LoadError error={dashboard.error} retry={() => void dashboard.refetch()} />
      )}
    </Page>
  )
}

function Lead({ text }: { text: string }) {
  const { today } = useMeta()
  const weekday = formatLongDate(today).split(',')[0]
  return (
    <header className="pt-1 pb-6">
      <time dateTime={today} className="text-quiet">
        {weekday}, <span className="figures">{formatDate(today)}</span>
      </time>
      <h1 className="mt-1 font-serif text-display leading-[1.04] font-normal tracking-[-0.015em]">{text}</h1>
    </header>
  )
}

function DaySheet({ dashboard }: { dashboard: Dashboard }) {
  const { followUps, markDone } = useDoneFollowUps(dashboard.follow_ups)
  const overdue = followUps.filter((followUp) => followUp.group === 'Overdue').length
  const { months } = dashboard
  return (
    <>
      <Lead text={sentence(overdue, dashboard.late_count)} />
      <div className="grid grid-cols-[minmax(400px,9fr)_minmax(0,16fr)] gap-4">
        <div className="flex min-w-0 flex-col gap-4">
          <FollowUps followUps={followUps} onDone={markDone} />
          <RecentActivity entries={dashboard.recent} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Panel className="grid grid-cols-[14rem_minmax(0,1fr)] gap-7">
            <Figures figures={dashboard} />
            <section aria-label="Revenue won by month" className="min-w-0">
              <h2 className="text-heading">Revenue won by month</h2>
              <FigureTable
                name="Revenue won by month"
                columns={['Month', 'Revenue won']}
                rows={months.map(({ month, value }) => [formatMonthAndYear(month), formatMoney(value)])}
              />
              <Suspense fallback={<div className="h-[350px]" />}>
                <RevenueChart months={months} height={350} />
              </Suspense>
            </section>
          </Panel>
          <div className="grid grid-cols-2 gap-4">
            <Panel title="Deals won by month">
              <FigureTable
                name="Deals won by month"
                columns={['Month', 'Deals won']}
                rows={months.map(({ month, count }) => [formatMonthAndYear(month), count])}
              />
              <Suspense fallback={<div className="h-[330px]" />}>
                <DealsWonChart months={months} height={330} />
              </Suspense>
            </Panel>
            <StageBars stages={dashboard.open_stages} />
          </div>
          <Funnel stages={dashboard.funnel} />
        </div>
      </div>
    </>
  )
}

function Empty() {
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Lead text="A clean slate." />
      <EmptyState
        Icon={LayoutDashboard}
        title="Nothing to show yet"
        text="Your follow-ups, pipeline and results will appear here. Start with someone you deal with."
        action="Add contact"
        onAdd={() => setAdding(true)}
      />
      {adding && <ContactForm onClose={() => setAdding(false)} />}
    </>
  )
}
