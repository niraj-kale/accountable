import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseTheme, savedTheme } from './theme'

const page = document.documentElement

/** The device's light or dark setting. Hoisted, because theme.ts listens to it as it loads. */
const device = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const query = {
    matches: false,
    addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => void listeners.delete(listener),
  }
  window.matchMedia = () => query as unknown as MediaQueryList
  return {
    turn(mode: 'light' | 'dark') {
      query.matches = mode === 'dark'
      for (const listener of listeners) listener()
    },
  }
})

function expectPage(mode: 'light' | 'dark') {
  expect(page.getAttribute('data-theme')).toBe(mode === 'dark' ? 'dark' : null)
  expect(page.style.colorScheme).toBe(mode === 'dark' ? 'dark' : '')
}

beforeEach(() => device.turn('light'))
afterEach(() => vi.restoreAllMocks())

describe('the theme', () => {
  it('is System until another has been chosen', () => {
    expect(savedTheme()).toBe('system')
  })

  it('is System when what was saved is no theme', () => {
    localStorage.setItem('accountable-theme', 'purple')
    expect(savedTheme()).toBe('system')
  })

  it.each(['light', 'dark'] as const)('keeps a %s choice saved before there was System', (mode) => {
    localStorage.setItem('accountable-theme', mode)
    expect(savedTheme()).toBe(mode)
  })

  it('marks the page and is saved when Dark, then Light, is chosen', () => {
    chooseTheme('dark')
    expectPage('dark')
    expect(savedTheme()).toBe('dark')
    chooseTheme('light')
    expectPage('light')
    expect(localStorage.getItem('accountable-theme')).toBe('light')
  })

  it('follows the device as soon as System is chosen', () => {
    chooseTheme('light')
    device.turn('dark')
    chooseTheme('system')
    expectPage('dark')
    expect(savedTheme()).toBe('system')
  })

  it("follows a change of the device's setting under System", () => {
    device.turn('dark')
    expectPage('dark')
    device.turn('light')
    expectPage('light')
  })

  it.each(['light', 'dark'] as const)('stays %s when the device changes', (mode) => {
    chooseTheme(mode)
    device.turn(mode === 'dark' ? 'light' : 'dark')
    expectPage(mode)
  })

  it('still works, and keeps the choice, when the browser refuses storage', () => {
    const refuse = () => {
      throw new DOMException('Refused', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    expect(savedTheme()).toBe('system')
    chooseTheme('dark')
    expectPage('dark')
    expect(savedTheme()).toBe('dark')
    device.turn('light')
    expectPage('dark')
  })
})
