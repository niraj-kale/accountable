import { ArrowRight, Pencil, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { messageOf, request } from '../../api/client'
import { useRefresh, useTimeline } from '../../api/hooks'
import type { Entry } from '../../api/types'
import { IconButton } from '../../components/Button'
import { TextLink } from '../../components/Details'
import { Question } from '../../components/Dialog'
import { Label } from '../../components/labels'
import { say, sayProblem } from '../../components/messages'
import { Panel } from '../../components/Panel'
import { formatDate } from '../../lib/format'
import { EditActivity, LogActivity } from './ActivityForm'
import { ACTIVITY_ICONS } from './icons'
import { useMarkDone } from './useMarkDone'

interface Props {
  kind: 'contact' | 'deal'
  id: number
}

/** Everything that has happened with a contact or a deal, and the form for adding to it. */
export function Timeline({ kind, id }: Props) {
  const entries = useTimeline(kind, id)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [deleting, setDeleting] = useState<Entry | null>(null)
  return (
    <div className="grid gap-3.5">
      <LogActivity on={kind === 'contact' ? { contact_id: id } : { deal_id: id }} />
      <Panel title="Timeline">
        {entries.data?.length === 0 && (
          <p className="py-2 text-quiet">Nothing yet. Calls, notes, emails and changes of stage will appear here.</p>
        )}
        {!entries.data && entries.isError && (
          <p role="alert" className="py-2 font-medium text-alert">
            {messageOf(entries.error)}
          </p>
        )}
        <ul className="divide-y divide-page">
          {entries.data?.map((entry) =>
            entry.kind === 'stage' ? (
              <StageChange key={`stage-${entry.id}`} entry={entry} />
            ) : (
              <Activity
                key={`activity-${entry.id}`}
                entry={entry}
                onEdit={() => setEditing(entry)}
                onDelete={() => setDeleting(entry)}
              />
            ),
          )}
        </ul>
      </Panel>
      {editing && <EditActivity activity={editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteActivity activity={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}

function Line({ entry, icon, children }: { entry: Entry; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="group flex gap-3.5 py-3">
      <time dateTime={entry.on} className="figures w-24 shrink-0 pt-px text-small text-quiet">
        {formatDate(entry.on)}
      </time>
      <span className="pt-0.5 text-quiet">{icon}</span>
      <div className="min-w-0 flex-1">
        {children}
        {entry.deal_name !== null && entry.deal_id !== null && (
          <p className="mt-0.5 truncate text-small" title={entry.deal_name}>
            <TextLink to={`/deals/${entry.deal_id}`}>{entry.deal_name}</TextLink>
          </p>
        )}
        {entry.added_by && <p className="mt-0.5 text-small text-quiet wrap-anywhere">by {entry.added_by}</p>}
      </div>
    </li>
  )
}

function StageChange({ entry }: { entry: Entry }) {
  return (
    <Line entry={entry} icon={<ArrowRight size={16} aria-label="Stage" />}>
      <p className="text-quiet">
        Moved from {entry.from_stage} to {entry.to_stage}
      </p>
    </Line>
  )
}

function Activity({ entry, onEdit, onDelete }: { entry: Entry; onEdit: () => void; onDelete: () => void }) {
  const type = entry.type!
  const Icon = ACTIVITY_ICONS[type]
  return (
    <Line entry={entry} icon={<Icon size={16} aria-hidden />}>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 whitespace-pre-line wrap-anywhere">
          <span className="mr-2 font-semibold">{type}</span>
          {entry.description}
        </p>
        <span className="flex shrink-0 gap-0.5">
          <IconButton label={`Edit ${type.toLowerCase()}`} onClick={onEdit}>
            <Pencil size={15} aria-hidden />
          </IconButton>
          <IconButton label={`Delete ${type.toLowerCase()}`} onClick={onDelete} className="hover:text-alert">
            <Trash2 size={15} aria-hidden />
          </IconButton>
        </span>
      </div>
      {entry.follow_up_on && <FollowUp entry={entry} on={entry.follow_up_on} />}
    </Line>
  )
}

function FollowUp({ entry, on }: { entry: Entry; on: string }) {
  const { done, markDone } = useMarkDone(entry)
  const overdue = entry.overdue && !done
  return (
    <label
      className={`mt-1.5 inline-flex max-w-full cursor-pointer items-baseline gap-2 text-small ${done ? 'text-quiet' : ''}`}
    >
      <input
        type="checkbox"
        checked={done}
        onChange={(event) =>
          void markDone(event.target.checked).catch((error: unknown) => sayProblem(messageOf(error)))
        }
        className="size-4 shrink-0 translate-y-0.5 accent-ink"
      />
      <span className="min-w-0 wrap-anywhere">
        <span className={done ? 'line-through' : ''}>
          Follow up{' '}
          <time dateTime={on} className="figures">
            {formatDate(on)}
          </time>
          {entry.next_step && `: ${entry.next_step}`}
        </span>
        {overdue && (
          <span className="ml-2">
            <Label name="Overdue" />
          </span>
        )}
        {done && <span className="ml-2">Done</span>}
      </span>
    </label>
  )
}

function DeleteActivity({ activity, onClose }: { activity: Entry; onClose: () => void }) {
  const refresh = useRefresh()
  const [deleting, setDeleting] = useState(false)
  const type = activity.type!.toLowerCase()

  const remove = async () => {
    setDeleting(true)
    try {
      await request('DELETE', `/activities/${activity.id}`)
      say(`${activity.type} deleted.`)
    } catch (error) {
      sayProblem(messageOf(error))
    }
    onClose()
    void refresh()
  }

  return (
    <Question
      title={`Delete this ${type}?`}
      yes={`Delete ${type}`}
      no="Cancel"
      onYes={() => void remove()}
      onNo={onClose}
      disabled={deleting}
    >
      <p className="line-clamp-4 whitespace-pre-line wrap-anywhere">{activity.description}</p>
      {activity.follow_up_on && !activity.done && <p className="mt-2">Its open follow-up will be deleted too.</p>}
    </Question>
  )
}
