import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { useId, useState } from 'react'
import { Button, Header, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Separator } from 'react-aria-components'
import { useSession } from '../../auth/session'
import { LeaveQuestion, somethingToLose } from '../../components/LeaveGuard'
import { initials } from '../../lib/person'
import { chooseTheme, savedTheme, type Theme } from '../../lib/theme'

const THEMES = [
  { theme: 'light', name: 'Light', Icon: Sun },
  { theme: 'dark', name: 'Dark', Icon: Moon },
  { theme: 'system', name: 'System', Icon: Monitor },
] as const

/** The highlighted row is outlined inside, because a faint fill alone can't be seen. */
const ITEM =
  'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 outline-none data-focused:bg-float-hover data-focused:outline-2 data-focused:-outline-offset-2 data-focused:outline-ink data-focused:outline-solid'

/** Behind the initials of whoever is signed in: who they are, the theme, and signing out. */
export function UserMenu() {
  const { name, email, signOut } = useSession()
  const [theme, setTheme] = useState(savedTheme)
  const [asking, setAsking] = useState(false)
  const who = useId()

  const choose = (chosen: Theme) => {
    chooseTheme(chosen)
    setTheme(chosen)
  }

  const askOrSignOut = () => {
    if (somethingToLose()) setAsking(true)
    else void signOut()
  }

  return (
    <>
      <MenuTrigger>
        <Button
          aria-label="Your account"
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-small font-semibold text-on-ink"
        >
          {initials(name, email)}
        </Button>
        <Popover
          placement="bottom end"
          className="z-30 w-60 animate-appear overflow-auto rounded-control bg-float p-1.5 shadow-dialog"
        >
          <div id={who} className="px-2.5 py-1.5 wrap-anywhere">
            {name && <p className="font-semibold">{name}</p>}
            <p className={name ? 'text-small text-quiet' : 'font-semibold'}>{email}</p>
          </div>
          <Menu aria-label="Your account" aria-describedby={who} className="outline-none">
            <MenuSection
              selectionMode="single"
              selectedKeys={[theme]}
              disallowEmptySelection
              onSelectionChange={(keys) => choose([...keys][0] as Theme)}
            >
              <Header className="px-2.5 pt-2 pb-1 text-small font-medium text-quiet">Theme</Header>
              {THEMES.map(({ theme, name, Icon }) => (
                <MenuItem
                  key={theme}
                  id={theme}
                  textValue={name}
                  className={`${ITEM} data-selected:bg-ink data-selected:text-on-ink data-selected:data-focused:outline-on-ink data-selected:data-focused:-outline-offset-4`}
                >
                  {({ isSelected }) => (
                    <>
                      <Icon size={16} aria-hidden />
                      {name}
                      {isSelected && <Check size={16} aria-hidden className="ml-auto" />}
                    </>
                  )}
                </MenuItem>
              ))}
            </MenuSection>
            <Separator className="my-1.5 h-px bg-mist" />
            <MenuItem onAction={askOrSignOut} className={ITEM}>
              <LogOut size={16} aria-hidden />
              Sign out
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      {asking && <LeaveQuestion onStay={() => setAsking(false)} onLeave={() => void signOut()} />}
    </>
  )
}
