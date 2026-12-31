import { X } from 'lucide-react'
import { useEffect } from 'react'
import { toast, Toaster } from 'sonner'

/** Where messages about finished and failed changes appear. */
export function Messages() {
  return (
    <Toaster
      position="bottom-center"
      offset={24}
      containerAriaLabel="Messages"
      toastOptions={{ unstyled: true, className: 'flex w-full justify-center' }}
    />
  )
}

interface MessageProps {
  id: string | number
  text: string
  problem?: boolean
  onUndo?: () => void
}

function Message({ id, text, problem = false, onUndo }: MessageProps) {
  const undo = () => {
    toast.dismiss(id)
    onUndo?.()
  }

  // The message may be a long way from the keyboard's place on the page.
  useEffect(() => {
    if (!onUndo) return
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.matches('input, textarea, select')
      if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey) || event.shiftKey || typing) return
      event.preventDefault()
      undo()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div
      role={problem ? 'alert' : undefined}
      className={`flex max-w-xl items-center gap-3.5 rounded-panel py-2.5 pr-2.5 pl-4.5 text-panel shadow-lifted ${problem ? 'bg-raspberry-deep' : 'bg-ink'}`}
    >
      <span className="line-clamp-3 min-w-0 wrap-anywhere">{text}</span>
      {onUndo && (
        <button
          type="button"
          onClick={undo}
          title="Undo (Ctrl+Z or Cmd+Z)"
          aria-keyshortcuts="Control+Z Meta+Z"
          className="shrink-0 rounded-lg bg-green px-3 py-1.5 font-semibold text-ink hover:bg-green-strong focus-visible:outline-panel"
        >
          Undo
        </button>
      )}
      <button
        type="button"
        aria-label="Close message"
        onClick={() => toast.dismiss(id)}
        className="grid size-8 shrink-0 place-items-center rounded-lg opacity-80 hover:opacity-100 focus-visible:outline-panel"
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

/** Offers Undo for 10 seconds. A newer one takes its place, so Ctrl+Z always undoes the latest. */
export function sayWithUndo(text: string, onUndo: () => void): void {
  toast.custom((id) => <Message id={id} text={text} onUndo={onUndo} />, { id: 'undo', duration: UNDO_FOR })
}
