import { X } from 'lucide-react'
import { useEffect } from 'react'
import { toast, Toaster } from 'sonner'

/** Where messages about finished and failed changes appear. */
export function Messages() {
  return (
    <Toaster
      position="bottom-center"
      offset={24}
      // Side by side rather than in a pile, so every Undo can be reached.
      expand
      visibleToasts={8}
      containerAriaLabel="Messages"
      toastOptions={{ unstyled: true, className: 'flex w-full justify-center' }}
    />
  )
}

/** Where Ctrl+Z is about what's being typed or chosen, not the last change saved. A part of a date isn't an input. */
const EDITING = 'input, textarea, select, form, [role=dialog], [role=alertdialog]'

/** The messages that can still be undone, oldest first. */
let undoable: (string | number)[] = []

interface MessageProps {
  id: string | number
  text: string
  problem?: boolean
  onUndo?: () => void
}

function Message({ id, text, problem = false, onUndo }: MessageProps) {
  const canUndo = onUndo !== undefined
  useEffect(() => {
    if (!canUndo) return
    undoable.push(id)
    return () => {
      undoable = undoable.filter((other) => other !== id)
    }
  }, [id, canUndo])

  const undo = () => {
    // A message takes a moment to leave, and could be pressed again.
    if (!undoable.includes(id)) return
    undoable = undoable.filter((other) => other !== id)
    toast.dismiss(id)
    onUndo?.()
  }

  // The message may be a long way from the keyboard's place on the page.
  useEffect(() => {
    if (!onUndo) return
    const onKeyDown = (event: KeyboardEvent) => {
      const editing = event.target instanceof Element && event.target.closest(EDITING) !== null
      if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey) || event.shiftKey || editing) return
      // Only the latest message answers, and only once for each press.
      if (event.defaultPrevented || undoable.at(-1) !== id) return
      event.preventDefault()
      undo()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  // The usual outline is ink, which wouldn't show against the message.
  const outline = problem ? 'focus-visible:outline-white' : 'focus-visible:outline-on-ink'

  return (
    <div
      role={problem ? 'alert' : undefined}
      className={`flex max-w-xl items-center gap-3.5 rounded-panel py-2.5 pr-2.5 pl-4.5 shadow-lifted ${problem ? 'bg-raspberry-deep text-white' : 'bg-ink text-on-ink'}`}
    >
      <span className="line-clamp-3 min-w-0 wrap-anywhere">{text}</span>
      {onUndo && (
        <button
          type="button"
          onClick={undo}
          title="Undo (Ctrl+Z or Cmd+Z)"
          aria-keyshortcuts="Control+Z Meta+Z"
          className={`shrink-0 rounded-lg bg-green px-3 py-1.5 font-semibold text-midnight hover:bg-green-strong ${outline}`}
        >
          Undo
        </button>
      )}
      <button
        type="button"
        aria-label="Close message"
        onClick={() => toast.dismiss(id)}
        className={`grid size-8 shrink-0 place-items-center rounded-lg opacity-80 hover:opacity-100 ${outline}`}
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  )
}

const UNDO_FOR = 10_000

export function say(text: string): void {
  toast.custom((id) => <Message id={id} text={text} />, { duration: 5000 })
}

export function sayProblem(text: string): void {
  toast.custom((id) => <Message id={id} text={text} problem />, { duration: 10_000 })
}

/** Offers Undo for 10 seconds, whatever else appears. Ctrl+Z undoes the latest first. */
export function sayWithUndo(text: string, onUndo: () => void): void {
  toast.custom((id) => <Message id={id} text={text} onUndo={onUndo} />, { duration: UNDO_FOR })
}
