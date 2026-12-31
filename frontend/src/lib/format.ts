/** Dates are kept as text like 2026-12-31, and worked out in UTC so time zones never shift them. */
const DAY = 86_400_000

function toUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

const withOptions = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
  return (iso: string) => format.format(toUtc(iso))
}

const monthAndYear = withOptions({ month: 'short', year: 'numeric' })
const monthAndDay = withOptions({ month: 'short', day: 'numeric' })

/** Dec 31, 2026 */
export const formatDate = withOptions({ month: 'short', day: 'numeric', year: 'numeric' })

/** Dec */
export const formatMonth = withOptions({ month: 'short' })

/** Dec 2026 */
export const formatMonthAndYear = monthAndYear

/** Thursday, Dec 31, 2026 */
export function formatLongDate(iso: string): string {
  return `${withOptions({ weekday: 'long' })(iso)}, ${formatDate(iso)}`
}

/** Jan 29 where there's little room, or Jan 2025 when it's too far off for the month to be clear. */
export function formatShortDate(iso: string, today: string): string {
  const near = Math.abs(daysBetween(today, iso)) < 330
  return near ? monthAndDay(iso) : monthAndYear(iso)
}

export function relativeDay(iso: string, today: string): string {
  if (iso === today) return 'Today'
  return daysBetween(iso, today) === 1 ? 'Yesterday' : formatShortDate(iso, today)
}

export function addDays(iso: string, days: number): string {
  return new Date(toUtc(iso).getTime() + days * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return (toUtc(to).getTime() - toUtc(from).getTime()) / DAY
}

const numbers = new Intl.NumberFormat('en-US')

/** 1 deal, 2 deals */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${numbers.format(count)} ${count === 1 ? one : many}`
}
