import { afterEach, describe, expect, it, vi } from 'vitest'
import { savedMode, switchTo } from './theme'

const page = document.documentElement

afterEach(() => vi.restoreAllMocks())

describe('the light or dark choice', () => {
  it('is light until dark has been chosen', () => {
    expect(savedMode()).toBe('light')
  })

  it('is light when what was saved is neither mode', () => {
    localStorage.setItem('accountable-theme', 'purple')
    expect(savedMode()).toBe('light')
  })

  it('marks the page and is saved when switched to dark', () => {
    switchTo('dark')
    expect(page).toHaveAttribute('data-theme', 'dark')
    expect(page.style.colorScheme).toBe('dark')
    expect(savedMode()).toBe('dark')
  })

  it('removes the mark and is saved when switched back to light', () => {
    switchTo('dark')
    switchTo('light')
    expect(page).not.toHaveAttribute('data-theme')
    expect(page.style.colorScheme).toBe('')
    expect(localStorage.getItem('accountable-theme')).toBe('light')
  })

  it('still switches when the browser refuses storage', () => {
    const refuse = () => {
      throw new DOMException('Refused', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    expect(savedMode()).toBe('light')
    switchTo('dark')
    expect(page).toHaveAttribute('data-theme', 'dark')
  })
})
