import type { ReactNode } from 'react'

interface Props {
  title?: string
  /** Shown on the right of the title, such as an Add button. */
  action?: ReactNode
  className?: string
  children: ReactNode
}

export function Panel({ title, action, className = '', children }: Props) {
  return (
    <section aria-label={title} className={`min-w-0 rounded-panel bg-panel px-5.5 py-5 ${className}`}>
      {title && (
        <div className="mb-2 flex min-h-7.5 items-center justify-between gap-3">
          <h2 className="text-heading">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
