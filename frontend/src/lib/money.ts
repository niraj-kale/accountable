const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const short = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
})

/** $48,000 */
export function formatMoney(value: number): string {
  return dollars.format(value)
}

/** $20K, for the side of a chart */
export function formatThousands(value: number): string {
  return short.format(value)
}

const LARGEST = 999_999_999

/** Reads an amount as people type it: 48000, 48,000 or $48,000. Nothing typed is no value. */
export function readMoney(text: string): { value: number | null } | { problem: string } {
  const typed = text.replace(/\s/g, '')
  if (!typed) return { value: null }
  const [, whole, cents] = typed.match(/^\$?(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/) ?? []
  if (!whole) return { problem: 'Enter an amount, such as $48,000.' }
  if (cents && Number(cents) !== 0) return { problem: 'Use whole dollars, without cents.' }
  const value = Number(whole.replaceAll(',', ''))
  return value > LARGEST ? { problem: `Use ${formatMoney(LARGEST)} or less.` } : { value }
}

/** Value times probability, added up exactly and rounded once. The backend uses the same rule. */
export function expectedRevenue(deals: { value: number | null; probability: number }[]): number {
  const hundredths = deals.reduce((sum, deal) => sum + (deal.value ?? 0) * deal.probability, 0)
  return Math.floor((hundredths + 50) / 100)
}
