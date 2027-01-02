import { Briefcase, Building, Check, Kanban, LayoutDashboard, Users } from 'lucide-react'
import { createContext, use } from 'react'
import { NavLink, Outlet, ScrollRestoration } from 'react-router'
import { useMetaQuery } from '../api/hooks'
import type { Meta } from '../api/types'
import { LoadError } from './LoadError'
import { Messages } from './messages'
import { NAV_ITEM } from './navItem'
import { ThemeToggle } from './ThemeToggle'
import { TopBar } from './TopBar'

const SECTIONS = [
  { to: '/', name: 'Dashboard', Icon: LayoutDashboard },
  { to: '/organizations', name: 'Organizations', Icon: Building },
  { to: '/contacts', name: 'Contacts', Icon: Users },
  { to: '/deals', name: 'Deals', Icon: Briefcase },
  { to: '/pipeline', name: 'Pipeline', Icon: Kanban },
]

const MetaContext = createContext<Meta | null>(null)

/** Today's date and the stages, as the backend sees them. */
export function useMeta(): Meta {
  const meta = use(MetaContext)
  if (!meta) throw new Error('useMeta only works inside the Shell')
  return meta
}

export const MetaProvider = MetaContext

export function Shell() {
  const meta = useMetaQuery()
  return (
    <div className="grid min-h-screen grid-cols-[92px_minmax(0,1fr)]">
      <a
        href="#content"
        className="fixed top-2 left-2 z-30 -translate-y-20 rounded-control bg-ink px-4 py-2 text-on-ink focus:translate-y-0"
      >
        Skip to the page
      </a>
      <div className="sticky top-0 flex h-screen flex-col items-center py-5.5">
        <div
          role="img"
          aria-label="Accountable"
          className="mb-6 grid size-10 place-items-center rounded-panel bg-midnight text-green"
        >
          <Check size={22} aria-hidden />
        </div>
        <nav aria-label="Sections" className="grid gap-1.5">
          {SECTIONS.map(({ to, name, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={`${NAV_ITEM} aria-[current=page]:bg-panel aria-[current=page]:font-semibold aria-[current=page]:text-ink`}
            >
              <Icon size={20} aria-hidden />
              {name}
            </NavLink>
          ))}
        </nav>
        <ThemeToggle className="mt-auto" />
      </div>
      <div className="flex min-w-0 flex-col">
        <TopBar />
        {meta.data ? (
          <MetaContext value={meta.data}>
            <Outlet />
          </MetaContext>
        ) : (
          meta.isError && <LoadError error={meta.error} retry={() => void meta.refetch()} />
        )}
      </div>
      <Messages />
      <ScrollRestoration />
    </div>
  )
}
