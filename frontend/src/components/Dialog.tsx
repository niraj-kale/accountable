import type { ReactNode } from 'react'
import { Dialog as AriaDialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { Button } from './Button'

interface Props {
  title: string
  /** Called when Escape is pressed. */
  onClose: () => void
  /** For a question that needs an answer before anything else. */
  question?: boolean
  children: ReactNode
}

export function Dialog({ title, onClose, question = false, children }: Props) {
  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      className="fixed inset-0 z-20 grid animate-appear place-items-center overflow-y-auto bg-shade p-6"
    >
      <Modal className={`w-full animate-rise ${question ? 'max-w-md' : 'max-w-xl'}`}>
        <AriaDialog
          role={question ? 'alertdialog' : 'dialog'}
          className="rounded-panel bg-panel p-6 shadow-dialog outline-none"
        >
          <Heading slot="title" className="mb-4 text-large leading-tight wrap-anywhere">
            {title}
          </Heading>
          {children}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  )
}

interface QuestionProps {
  title: string
  children: ReactNode
  /** The button that goes ahead, and the one that doesn't. */
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
  disabled?: boolean
}

export function Question({ title, children, yes, no, onYes, onNo, disabled }: QuestionProps) {
  return (
    <Dialog title={title} onClose={onNo} question>
      <div className="text-quiet">{children}</div>
      <div className="mt-6 flex justify-end gap-2.5">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog starts on the safe choice, so Enter takes it */}
        <Button autoFocus onClick={onNo}>
          {no}
        </Button>
        <Button look="danger" onClick={onYes} disabled={disabled}>
          {yes}
        </Button>
      </div>
    </Dialog>
  )
}
