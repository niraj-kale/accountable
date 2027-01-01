import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Panel } from './Panel'

/** Names and what they are, one to a line. Anything blank says so. */
export function Details({ items }: { items: [name: string, value: ReactNode][] }) {
  return (
    <Panel title="Details">
      <dl className="divide-y divide-page">
        {items.map(([name, value]) => (
          <div key={name} className="flex gap-4 py-2.5">
            <dt className="w-28 shrink-0 text-quiet">{name}</dt>
            <dd className="min-w-0 whitespace-pre-line wrap-anywhere">
              {value ?? <span className="text-quiet">Not added</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-medium text-cerulean-deep hover:underline">
      {children}
    </Link>
  )
}

interface LinkedProps {
  title: string
  /** What the button adds, such as "deal". */
  adds: string
  onAdd: () => void
  /** Said when there are none. */
  empty: string
  children: ReactNode[]
}

/** The records linked to the one on the page, with a button to add another. */
export function Linked({ title, adds, onAdd, empty, children }: LinkedProps) {
  return (
    <Panel
      title={title}
      action={
        <button
          type="button"
          onClick={onAdd}
          className="-mr-2 flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-cerulean-deep hover:bg-well"
        >
          <Plus size={15} aria-hidden />
          Add {adds}
        </button>
      }
    >
      {children.length === 0 ? (
        <p className="py-2 text-quiet">{empty}</p>
      ) : (
        <ul className="divide-y divide-page">{children}</ul>
      )}
    </Panel>
  )
}
