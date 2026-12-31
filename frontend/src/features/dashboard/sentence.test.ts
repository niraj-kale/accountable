import { expect, it } from 'vitest'
import { sentence } from './sentence'

it.each([
  [4, 3, '4 follow-ups are overdue and 3 deals are running late.'],
  [1, 1, '1 follow-up is overdue and 1 deal is running late.'],
  [2, 0, '2 follow-ups are overdue. No deals are running late.'],
  [1, 0, '1 follow-up is overdue. No deals are running late.'],
  [0, 3, '3 deals are running late. No follow-ups are overdue.'],
  [0, 1, '1 deal is running late. No follow-ups are overdue.'],
  [0, 0, 'Nothing is overdue and no deals are running late.'],
])('%i overdue and %i late: %s', (overdue, late, expected) => {
  expect(sentence(overdue, late)).toBe(expected)
})
