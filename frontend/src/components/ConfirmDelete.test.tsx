import { expect, it } from 'vitest'
import { whatHappens } from './ConfirmDelete'

const none = { contacts: 0, deals: 0, entries: 0, open_follow_ups: 0 }

it.each([
  ['contact', none, 'Nothing else will change.'],
  ['contact', { ...none, deals: 1 }, '1 linked deal will stay, without a main contact.'],
  [
    'contact',
    { ...none, deals: 2, entries: 5, open_follow_ups: 1 },
    '2 linked deals will stay, without a main contact. 5 timeline entries will be deleted, including 1 open follow-up.',
  ],
  ['contact', { ...none, entries: 1 }, '1 timeline entry will be deleted.'],
  ['organization', none, 'Nothing else will change.'],
  ['organization', { ...none, contacts: 1 }, '1 linked contact will stay, without an organization.'],
  ['organization', { ...none, deals: 3 }, '3 linked deals will stay, without an organization.'],
  [
    'organization',
    { ...none, contacts: 2, deals: 1 },
    '2 linked contacts and 1 linked deal will stay, without an organization.',
  ],
  ['deal', none, 'Nothing else will change.'],
  [
    'deal',
    { ...none, entries: 4, open_follow_ups: 2 },
    '4 timeline entries will be deleted, including 2 open follow-ups.',
  ],
] as const)('%s with %o', (kind, preview, expected) => {
  expect(whatHappens(kind, preview)).toBe(expected)
})
