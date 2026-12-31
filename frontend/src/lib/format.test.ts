import { afterEach, describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatDate, formatLongDate, plural } from './format'

const zone = process.env.TZ

afterEach(() => {
  process.env.TZ = zone
})

describe('dates', () => {
  it.each(['America/Los_Angeles', 'UTC', 'Asia/Kolkata', 'Pacific/Auckland'])('are the same in %s', (tz) => {
    process.env.TZ = tz
    expect(formatDate('2026-12-31')).toBe('Dec 31, 2026')
    expect(formatDate('2027-01-01')).toBe('Jan 1, 2027')
    expect(formatLongDate('2026-12-31')).toBe('Thursday, Dec 31, 2026')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('count days across months, years and leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(daysBetween('2026-12-22', '2026-12-31')).toBe(9)
    expect(daysBetween('2026-03-01', '2026-11-15')).toBe(259)
  })
})

it('counts read naturally', () => {
  expect(plural(1, 'deal')).toBe('1 deal')
  expect(plural(0, 'deal')).toBe('0 deals')
  expect(plural(1200, 'deal')).toBe('1,200 deals')
  expect(plural(2, 'timeline entry', 'timeline entries')).toBe('2 timeline entries')
})
