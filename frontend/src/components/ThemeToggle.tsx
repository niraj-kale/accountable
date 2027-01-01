import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { savedMode, switchTo } from '../lib/theme'
import { NAV_ITEM } from './navItem'

/** Named for the mode it switches to. */
const OTHER = {
  light: { mode: 'dark', name: 'Dark mode', Icon: Moon },
  dark: { mode: 'light', name: 'Light mode', Icon: Sun },
} as const

export function ThemeToggle({ className = '' }: { className?: string }) {
  const [current, setCurrent] = useState(savedMode)
  const { mode, name, Icon } = OTHER[current]
  const toggle = () => {
    switchTo(mode)
    setCurrent(mode)
  }
  return (
    <button type="button" onClick={toggle} className={`${NAV_ITEM} ${className}`}>
      <Icon size={20} aria-hidden />
      {name}
    </button>
  )
}
