import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { Recent } from '../../api/types'
import { Panel } from '../../components/Panel'
import { useMeta } from '../../components/Shell'
import { formatDate, relativeDay } from '../../lib/format'
import { ACTIVITY_ICONS } from '../activities/icons'
import { about, pathTo } from './about'

export function RecentActivity({ entries }: { entries: Recent[] }) {
  const { today } = useMeta()
  return (
    <Panel title="Recent activity" className="flex-1">
      {entries.length === 0 && (
        <p className="py-2 text-quiet">Nothing yet. Calls, notes, emails and changes of stage will appear here.</p>
      )}
      <ul>
        {entries.map((entry) => {
          const Icon = entry.type ? ACTIVITY_ICONS[entry.type] : ArrowRight
          const text = entry.type ? entry.description! : `Moved from ${entry.from_stage} to ${entry.to_stage}`
          return (
            <li key={`${entry.kind}-${entry.id}`} className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-3 py-[7px]">
              <Icon size={16} aria-label={entry.type ?? 'Stage'} className="mt-0.5 text-quiet" />
              <div className="min-w-0">
                <span className="block truncate" title={text}>
                  {text}
                </span>
                <Link
                  to={pathTo(entry)}
                  title={about(entry)}
                  className="block truncate text-small text-quiet hover:text-ink hover:underline"
                >
                  {about(entry)}
                </Link>
              </div>
              <time dateTime={entry.on} title={formatDate(entry.on)} className="figures pt-0.5 text-small text-quiet">
                {relativeDay(entry.on, today)}
              </time>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
