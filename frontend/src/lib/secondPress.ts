/** In milliseconds. A little longer than the gap between two quick presses of a key. */
const PRESSED_AGAIN = 500

/** A little longer than the slowest double click Windows allows. */
const CLICKED_AGAIN = 1000

/** What a press is on: the whole button, say, not the icon inside it. */
function pressedOn(event: Event): EventTarget | null {
  const { target } = event
  if (!(target instanceof Element)) return target
  return target.closest('label') ?? target.closest('a, button, input, select, textarea') ?? target
}

/** While a calendar is open, a click anywhere else does nothing but close it. */
function onlyCloses(target: EventTarget | null): boolean {
  const calendar = document.querySelector('[data-calendar]')
  return calendar !== null && !calendar.contains(target as Node | null)
}

function ignore(event: Event) {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * A press can take away what was pressed: a follow-up leaves its list, or a form closes. The second
 * half of a double click, or of a key pressed twice, would then do something to whatever is there
 * instead. This ignores it, everywhere, unless it's on the same thing as the first.
 *
 * The browser counts every quick click in one place, even one the page never hears about, such as
 * the click that brings a window to the front. So a second click is only ignored after a first one
 * that could have done something.
 */
export function ignoreStraySecondPresses(): void {
  let first: { on: EventTarget | null; at: number } | null = null
  let key: { name: string; on: EventTarget | null; at: number } | null = null

  const onMouse = (event: MouseEvent) => {
    const on = pressedOn(event)
    if (event.type === 'mousedown') {
      if (event.detail > 1 && first && event.timeStamp - first.at < CLICKED_AGAIN) {
        first.at = event.timeStamp
      } else {
        first = onlyCloses(event.target) ? null : { on, at: event.timeStamp }
        key = null
      }
    }
    if (event.detail > 1 && first && on !== first.on) ignore(event)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      key = null
      return
    }
    const on = pressedOn(event)
    const again = key?.name === event.key && (event.repeat || event.timeStamp - key.at < PRESSED_AGAIN)
    if (again && on !== key?.on) ignore(event)
    else key = { name: event.key, on, at: event.timeStamp }
  }

  // On the window and before anything else, so nothing on the page hears about it.
  window.addEventListener('mousedown', onMouse, true)
  window.addEventListener('click', onMouse, true)
  window.addEventListener('keydown', onKeyDown, true)
}
