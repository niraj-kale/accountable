import { useEffect, useId, useSyncExternalStore } from 'react'
import { useBlocker } from 'react-router'
import { Question } from './Dialog'

/** Passed along when a page is left because its record was deleted, so nothing is asked. */
export const RECORD_DELETED = { recordDeleted: true }

/** Every guard on the page, oldest first. The router takes only one blocker, so the latest asks for them all. */
let guards: readonly string[] = []
const listeners = new Set<() => void>()

function setGuards(next: readonly string[]) {
  guards = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * Put on the page only while there's something to lose. Asks before a link, the browser's Back
 * button, or closing the tab loses it.
 */
export function LeaveGuard() {
  const id = useId()
  const isLatest = useSyncExternalStore(subscribe, () => guards.at(-1) === id)
  useEffect(() => {
    setGuards([...guards, id])
    return () => setGuards(guards.filter((other) => other !== id))
  }, [id])

  // Browsers show a question of their own when a tab is closed or refreshed.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return isLatest ? <Blocker /> : null
}

function Blocker() {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const samePage = currentLocation.pathname === nextLocation.pathname
    return !samePage && !(nextLocation.state as Partial<typeof RECORD_DELETED> | null)?.recordDeleted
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
