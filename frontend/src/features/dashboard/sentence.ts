import { plural } from '../../lib/format'

/** What needs attention today, in one line. */
export function sentence(overdue: number, late: number): string {
  const followUps = `${plural(overdue, 'follow-up')} ${overdue === 1 ? 'is' : 'are'} overdue`
  const deals = `${plural(late, 'deal')} ${late === 1 ? 'is' : 'are'} running late`
  if (overdue > 0 && late > 0) return `${followUps} and ${deals}.`
  if (overdue > 0) return `${followUps}. No deals are running late.`
  if (late > 0) return `${deals}. No follow-ups are overdue.`
  return 'Nothing is overdue and no deals are running late.'
}
