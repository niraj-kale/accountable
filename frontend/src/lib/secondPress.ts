/** In milliseconds. A little longer than the gap between two quick presses of a key. */
const PRESSED_AGAIN = 500

/** What a press is on: the whole button, say, not the icon inside it. */
function pressedOn(event: Event): EventTarget | null {
  const { target } = event
  if (!(target instanceof Element)) return target
  return target.closest('label') ?? target.closest('a, button, input, select, textarea') ?? target
}

function ignore(event: Event) {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * A press can take away what was pressed: a follow-up leaves its list, or a form closes. The second
 * half of a double click, or of a key pressed twice, would then do something to whatever is there
 * instead. This ignores it, everywhere, unless it's on the same thing as the first.
 */
export function ignoreStraySecondPresses(): void {
  let clicked: EventTarget | null = null
  let key: { name: string; on: EventTarget | null; at: number } | null = null

  const onMouse = (event: MouseEvent) => {
    const on = pressedOn(event)
    if (event.detail > 1) {
      // The browser counts the clicks, so this follows the computer's own setting for a double click.
      if (on !== clicked) ignore(event)
    } else if (event.type === 'mousedown') {
      clicked = on
      key = null
    }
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
