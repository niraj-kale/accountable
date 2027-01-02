export type Theme = 'light' | 'dark' | 'system'

/** index.html uses the same key, and marks the page the same way, before the app loads. */
const KEY = 'accountable-theme'

/** Optional, because not everything that loads the app has it. */
const deviceDark = window.matchMedia?.('(prefers-color-scheme: dark)')

/** A choice the browser wouldn't store. It lasts until a reload. */
let unsaved: Theme | null = null

export function savedTheme(): Theme {
  if (unsaved) return unsaved
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

export function chooseTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme)
    unsaved = null
  } catch {
    unsaved = theme
  }
  mark(theme)
}

function mark(theme: Theme): void {
  const dark = theme === 'dark' || (theme === 'system' && !!deviceDark?.matches)
  const page = document.documentElement
  if (dark) page.dataset.theme = 'dark'
  else delete page.dataset.theme
  page.style.colorScheme = dark ? 'dark' : ''
}

// Listens for as long as the app is open, the sign-in screen included.
deviceDark?.addEventListener('change', () => mark(savedTheme()))
