import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Month } from '../../api/types'
import { aDashboard, fakeBackend, showApp } from '../../test-utils'

// jsdom does no layout, and a chart with no size draws nothing.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(350)
})
afterEach(() => vi.unstubAllGlobals())

const MONTHS: Month[] = [
  { month: '2026-08-01', value: 0, count: 0 },
  { month: '2026-09-01', value: 20_000, count: 1 },
  { month: '2026-10-01', value: 48_000, count: 2 },
]

async function showChart(name: string, months: Month[] = MONTHS) {
  fakeBackend({
    'GET /dashboard': aDashboard({ months, funnel: [{ stage: 'New', value: 0, carried_on: null }] }),
  })
  const app = showApp('/')
  const chart = await screen.findByRole('application', { name }, { timeout: 5000 })
  return { ...app, chart }
}

/** The words written on a chart, without its title. */
const labels = (chart: HTMLElement) => Array.from(chart.querySelectorAll('text'), (text) => text.textContent)

const nothingWon = MONTHS.map(({ month }) => ({ month, value: 0, count: 0 }))

it('draws revenue by month with short months and amounts, and marks this month with its total', async () => {
  const { chart } = await showChart('Revenue won by month')
  expect(labels(chart)).toEqual(expect.arrayContaining(['Aug', 'Sep', 'Oct', '$0', '$48,000']))
  expect(labels(chart).some((label) => /^\$\d+K$/.test(label ?? ''))).toBe(true)
})

it('still draws a scale when no revenue was won', async () => {
  const { chart } = await showChart('Revenue won by month', nothingWon)
  expect(labels(chart)).toEqual(expect.arrayContaining(['$0', '$500', '$1K']))
})

it('draws deals won by month on a scale of whole deals', async () => {
  const { chart } = await showChart('Deals won by month')
  expect(labels(chart)).toEqual(expect.arrayContaining(['Aug', 'Sep', 'Oct', '0', '1', '2']))
  expect(labels(chart).some((label) => label?.includes('.'))).toBe(false)
})

it('still draws a scale when no deals were won', async () => {
  const { chart } = await showChart('Deals won by month', nothingWon)
  expect(labels(chart)).toEqual(expect.arrayContaining(['0', '4']))
})

it.each([
  ['Revenue won by month', '$20,0001 deal won', '$48,0002 deals won'],
  ['Deals won by month', '1 deal won$20,000', '2 deals won$48,000'],
])('%s shows exact figures for each month reached with the arrow keys', async (name, september, october) => {
  const { chart, user } = await showChart(name)
  const tip = async (month: string) => (await screen.findByText(month, { selector: 'span' })).parentElement
  act(() => chart.focus())
  expect(await tip('Aug 2026')).toBeInTheDocument()
  await user.keyboard('{ArrowRight}')
  expect(await tip('Sep 2026')).toHaveTextContent(september)
  await user.keyboard('{ArrowRight}')
  expect(await tip('Oct 2026')).toHaveTextContent(october)
})
