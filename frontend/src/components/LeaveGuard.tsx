import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { useBlocker } from 'react-router'
import { Question } from './Dialog'

/** Passed along when a page is left because its record was deleted, so nothing is asked. */
export const RECORD_DELETED = { recordDeleted: true }

interface Guard {
  id: string
  hasSomethingToLose: () => boolean
}

/** Every guard on the page, oldest first. The router takes only one blocker, so the latest asks for them all. */
let guards: readonly Guard[] = []
const listeners = new Set<() => void>()

function setGuards(next: readonly Guard[]) {
  guards = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Whether leaving now would lose something typed. */
export function somethingToLose(): boolean {
  return guards.some((guard) => guard.hasSomethingToLose())
}

/**
 * Asks before a link, the browser's Back button, or closing the tab loses something. Put it on the
 * page only while there's something to lose, or give it `when`, which is called as the page is left.
 */
export function LeaveGuard({ when = () => true }: { when?: () => boolean }) {
  const id = useId()
  const latestWhen = useRef(when)
  useEffect(() => {
    latestWhen.current = when
  })
  const isLatest = useSyncExternalStore(subscribe, () => guards.at(-1)?.id === id)
  useEffect(() => {
    setGuards([...guards, { id, hasSomethingToLose: () => latestWhen.current() }])
    return () => setGuards(guards.filter((other) => other.id !== id))
  }, [id])

  // Browsers show a question of their own when a tab is closed or refreshed.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (latestWhen.current()) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return isLatest ? <Blocker /> : null
}

function Blocker() {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const samePage = currentLocation.pathname === nextLocation.pathname
    if (samePage || (nextLocation.state as Partial<typeof RECORD_DELETED> | null)?.recordDeleted) return false
    return somethingToLose()
  })
  return blocker.state === 'blocked' ? <LeaveQuestion onStay={blocker.reset} onLeave={blocker.proceed} /> : null
}

export function LeaveQuestion({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <Question title="Leave without saving?" yes="Leave without saving" no="Keep editing" onYes={onLeave} onNo={onStay}>
      What you typed will be lost.
    </Question>
  )
}
