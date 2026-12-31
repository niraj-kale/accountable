import { describe, expect, it } from 'vitest'
import cases from '../../../backend/tests/expected_revenue_cases.json'
import { expectedRevenue, formatMoney, formatThousands, readMoney } from './money'

describe('formatMoney', () => {
  it.each([
    [48000, '$48,000'],
    [0, '$0'],
    [950, '$950'],
    [999_999_999, '$999,999,999'],
  ])('%i', (value, text) => expect(formatMoney(value)).toBe(text))

  it('is short on a chart axis', () => {
    expect([0, 500, 20_000, 1_500_000].map(formatThousands)).toEqual(['$0', '$500', '$20K', '$1.5M'])
  })
})

describe('expectedRevenue', () => {
  it.each(cases)('$name', ({ deals, expected }) => expect(expectedRevenue(deals)).toBe(expected))
})

describe('readMoney', () => {
  it.each([
    ['48000', 48000],
    ['48,000', 48000],
    ['$48,000', 48000],
    [' $ 48 000 ', 48000],
    ['0', 0],
    ['48000.00', 48000],
    ['', null],
    ['   ', null],
  ])('reads "%s"', (text, value) => expect(readMoney(text)).toEqual({ value }))

  it.each(['48000.50', '$1,200.5', '0.99'])('explains why "%s" is refused', (text) => {
    expect(readMoney(text)).toEqual({ problem: 'Use whole dollars, without cents.' })
  })

  it.each(['abc', '48k', '1.2.3', '-5', '$', '€500', '12,34.'])('refuses "%s"', (text) => {
    expect(readMoney(text)).toEqual({ problem: 'Enter an amount, such as $48,000.' })
  })

  it('refuses an amount that is too large', () => {
    expect(readMoney('999,999,999')).toEqual({ value: 999_999_999 })
    expect(readMoney('1,000,000,000')).toEqual({ problem: 'Use $999,999,999 or less.' })
  })
})
