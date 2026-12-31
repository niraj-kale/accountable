import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { Question } from './Dialog'

/** Passed along when a page is left because its record was deleted, so nothing is asked. */
export const RECORD_DELETED = { recordDeleted: true }

/**
 * Put on the page only while there's something to lose. Asks before a link, the browser's Back
 * button, or closing the tab loses it.
 */
export function LeaveGuard() {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const samePage = currentLocation.pathname === nextLocation.pathname
    return !samePage && !(nextLocation.state as Partial<typeof RECORD_DELETED> | null)?.recordDeleted
  })

  // Browsers show a question of their own when a tab is closed or refreshed.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return blocker.state === 'blocked' ? <LeaveQuestion onStay={blocker.reset} onLeave={blocker.proceed} /> : null
}

export function LeaveQuestion({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <Question title="Leave without saving?" yes="Leave without saving" no="Keep editing" onYes={onLeave} onNo={onStay}>
      What you typed will be lost.
    </Question>
  )
}
