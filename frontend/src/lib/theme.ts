export type Mode = 'light' | 'dark'

/** index.html uses the same key, and marks the page the same way, before the app loads. */
const KEY = 'accountable-theme'

export function savedMode(): Mode {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function switchTo(mode: Mode): void {
  mark(mode)
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // The choice still works, and is only forgotten on a reload.
  }
}

function mark(mode: Mode): void {
  const page = document.documentElement
  if (mode === 'dark') page.dataset.theme = mode
  else delete page.dataset.theme
  page.style.colorScheme = mode === 'dark' ? mode : ''
}
