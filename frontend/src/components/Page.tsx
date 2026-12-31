import type { ReactNode } from 'react'

/** Sets the browser tab's title and the space around a page. */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="content" tabIndex={-1} className="w-full max-w-[1560px] min-w-0 py-6.5 pr-8 pl-3 outline-none">
      <title>{title === 'Accountable' ? title : `${title} | Accountable`}</title>
      {children}
    </main>
  )
}

export function PageHeading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-4 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-3">
      <h1 className="mr-auto min-w-0 text-title leading-tight tracking-tight wrap-anywhere">{title}</h1>
      {children}
    </header>
  )
}
