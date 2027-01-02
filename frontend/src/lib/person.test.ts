import { describe, expect, it } from 'vitest'
import { initials } from './person'

const EMAIL = 'sam.reed@example.com'

describe('initials', () => {
  it.each([
    ['Sam Reed', 'SR'],
    ['Sam', 'S'],
    ['Sam van Reed', 'SR'],
    ['  sam   reed  ', 'SR'],
    ['Élodie Ångström', 'ÉÅ'],
    // The accent typed as a mark of its own stays with its letter.
    ['e\u0301lodie', 'É'],
  ])('of the name "%s" are %s', (name, expected) => {
    expect(initials(name, EMAIL)).toBe(expected)
  })

  it.each([
    [EMAIL, 'SR'],
    ['sam@example.com', 'S'],
    ['sam.van.reed@example.com', 'SR'],
    ['.sam.@example.com', 'S'],
    ['émile.zola@example.com', 'ÉZ'],
  ])('without a name come from the email %s: %s', (email, expected) => {
    expect(initials(null, email)).toBe(expected)
  })

  it('come from the email when the name is only spaces', () => {
    expect(initials('   ', EMAIL)).toBe('SR')
  })
})
