import { useState } from 'react'
import { Link } from 'react-router'
import { messageOf, request } from '../../api/client'
import { useRefresh } from '../../api/hooks'
import type { FollowUp } from '../../api/types'
import { sayProblem, sayWithUndo } from '../../components/messages'
import { Panel } from '../../components/Panel'
import { useMeta } from '../../components/Shell'
import { daysBetween, formatDate, plural } from '../../lib/format'
import { about, pathTo } from './about'

const GROUPS = ['Overdue', 'Today', 'This week', 'Next week', 'Later'] as const
const SHOWN = 8

interface Props {
  followUps: FollowUp[]
  onDone: (followUp: FollowUp) => void
}

export function FollowUps({ followUps, onDone }: Props) {
  const [all, setAll] = useState(false)
  const shown = all ? followUps : followUps.slice(0, SHOWN)
  return (
    <Panel title="Follow-ups">
      {followUps.length === 0 && (
        <p className="py-2 text-quiet">No follow-ups to do. Set a date when you log a call, note or email.</p>
      )}
      {GROUPS.map((group) => {
        const mine = shown.filter((followUp) => followUp.group === group)
        if (mine.length === 0) return null
        return (
          <section key={group}>
            <h3
              className={`mt-4 mb-1 flex justify-between text-base ${group === 'Overdue' ? 'text-raspberry-deep' : ''}`}
            >
              {group}{' '}
              <span className="figures font-medium">
                {followUps.filter((followUp) => followUp.group === group).length}
              </span>
            </h3>
            <ul>
              {mine.map((followUp) => (
                <Item key={followUp.id} followUp={followUp} onDone={() => onDone(followUp)} />
              ))}
            </ul>
          </section>
        )
      })}
      {followUps.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-3 rounded-md font-semibold text-cerulean-deep hover:underline"
        >
          {all ? 'Show fewer' : `Show all ${plural(followUps.length, 'follow-up')}`}
        </button>
      )}
    </Panel>
  )
}

function Item({ followUp, onDone }: { followUp: FollowUp; onDone: () => void }) {
  const { today } = useMeta()
  const { on, what, group } = followUp
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-3 py-2">
      <input
        type="checkbox"
        checked={false}
        onChange={onDone}
        aria-label={`Mark done: ${what}`}
        title="Mark done"
        className="mt-px size-5.5 cursor-pointer appearance-none rounded-[7px] border-2 border-field hover:border-ink hover:bg-well"
      />
      <div className="min-w-0">
        <Link
          to={pathTo(followUp)}
          title={what}
          className="line-clamp-2 text-strong leading-snug font-semibold tracking-tight wrap-anywhere hover:underline"
        >
          {what}
        </Link>
        <span className="block truncate text-small text-quiet" title={about(followUp)}>
          {about(followUp)}
        </span>
      </div>
      <div className="pt-0.5 text-right text-small">
        <time dateTime={on} className="figures">
          {formatDate(on)}
        </time>
        {group === 'Overdue' && <span className="block text-quiet">{plural(daysBetween(on, today), 'day')} late</span>}
      </div>
    </li>
  )
}

/** Takes a follow-up off the list as soon as it's marked done, and offers to put it back. */
export function useDoneFollowUps(loaded: FollowUp[]) {
  const refresh = useRefresh()
  const [done, setDone] = useState<ReadonlySet<number>>(new Set())
  const hide = ({ id }: FollowUp) => setDone((before) => new Set(before).add(id))
  const show = ({ id }: FollowUp) => setDone((before) => new Set([...before].filter((other) => other !== id)))

  // Once a new list comes without them they needn't be hidden, and one opened again elsewhere can come back.
  const [list, setList] = useState(loaded)
  if (list !== loaded) {
    setList(loaded)
    setDone((before) => new Set([...before].filter((id) => loaded.some((followUp) => followUp.id === id))))
  }

  const save = async (followUp: FollowUp, isDone: boolean) => {
    await request('PATCH', `/activities/${followUp.id}`, { done: isDone })
    await refresh()
  }
  const undo = async (followUp: FollowUp) => {
    try {
      await save(followUp, false)
      show(followUp)
    } catch (error) {
      sayProblem(messageOf(error))
    }
  }
  const markDone = async (followUp: FollowUp) => {
    hide(followUp)
    try {
      await save(followUp, true)
      sayWithUndo(`${followUp.what} marked done.`, () => void undo(followUp))
    } catch (error) {
      show(followUp)
      sayProblem(messageOf(error))
    }
  }
  return {
    followUps: loaded.filter(({ id }) => !done.has(id)),
    markDone: (followUp: FollowUp) => void markDone(followUp),
  }
}
