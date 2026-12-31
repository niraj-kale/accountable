import { afterEach, describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatDate, formatLongDate, formatShortDate, plural, relativeDay } from './format'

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

  it('leave out the year only while the month makes it clear', () => {
    expect(formatShortDate('2027-01-29', '2026-12-31')).toBe('Jan 29')
    expect(formatShortDate('2026-02-05', '2026-12-31')).toBe('Feb 5')
    expect(formatShortDate('2025-12-31', '2026-12-31')).toBe('Dec 2025')
    expect(formatShortDate('2027-12-01', '2026-12-31')).toBe('Dec 2027')
  })

  it('count days across months, years and leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(daysBetween('2026-12-22', '2026-12-31')).toBe(9)
    expect(daysBetween('2026-03-01', '2026-11-15')).toBe(259)
  })

  it('say today and yesterday', () => {
    expect(relativeDay('2026-12-31', '2026-12-31')).toBe('Today')
    expect(relativeDay('2026-12-30', '2026-12-31')).toBe('Yesterday')
    expect(relativeDay('2026-12-29', '2026-12-31')).toBe('Dec 29')
  })
})

it('counts read naturally', () => {
  expect(plural(1, 'deal')).toBe('1 deal')
  expect(plural(0, 'deal')).toBe('0 deals')
  expect(plural(1200, 'deal')).toBe('1,200 deals')
  expect(plural(2, 'timeline entry', 'timeline entries')).toBe('2 timeline entries')
})
