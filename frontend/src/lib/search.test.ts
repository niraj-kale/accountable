import { expect, it } from 'vitest'
import { matcher } from './search'

const row = ['Harbor Foods', 'Café Zoë', null, 'Buyer (north)']

it.each([
  ['harbor', true],
  ['HARBOR', true],
  ['cafe zoe', true],
  ['CAFÉ', true],
  ['foods harbor', true],
  ['harbor buyer', true],
  ['  harbor   foods  ', true],
  ['', true],
  ['(north)', true],
  ['harbor bakery', false],
  ['harborfoods', false],
  ['.*', false],
  ['*', false],
  ['[', false],
  ['null', false],
])('"%s" is found: %s', (typed, found) => {
  expect(matcher(typed)(row)).toBe(found)
})
