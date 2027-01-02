import { Search } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { ComboBox, Header, Input, ListBox, ListBoxItem, ListBoxSection, Popover, type Key } from 'react-aria-components'
import { useNavigate } from 'react-router'
import { messageOf } from '../../api/client'
import { BOX } from '../../components/fields'
import { useSearch, type Found, type FoundGroup } from './useSearch'

const LABEL = 'Search organizations, contacts and deals'
const LONGEST_QUERY = 200

const GROUPS = [
  { kind: 'organizations', title: 'Organizations' },
  { kind: 'contacts', title: 'Contacts' },
  { kind: 'deals', title: 'Deals' },
] as const

/** Finds an organization, contact or deal by name, and opens it. */
export function SearchBox() {
  const [text, setText] = useState('')
  const navigate = useNavigate()
  const typed = text.trim()
  const { results, error } = useSearch(typed)

  /** A result's key is its address. */
  const open = (key: Key | null) => {
    if (key === null) return
    setText('')
    void navigate(String(key))
  }

  /**
   * Enter must not open a result found for older text. This looks before the list does, which
   * would open whatever the arrow keys are on.
   */
  const onKeyDownCapture = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || results?.typed === typed) return
    event.preventDefault()
    event.stopPropagation()
  }

  const nothingListed = () => {
    if (error) return messageOf(error)
    return results ? `Nothing matches "${results.typed}".` : 'Searching…'
  }

  return (
    <ComboBox
      aria-label={LABEL}
      allowsCustomValue
      allowsEmptyCollection={typed !== ''}
      menuTrigger="input"
      defaultFilter={() => true}
      inputValue={text}
      onInputChange={setText}
      // Never held, so the same record can be chosen again.
      selectedKey={null}
      onSelectionChange={open}
      className="w-full max-w-md"
    >
      <div className="relative" onKeyDownCapture={onKeyDownCapture}>
        <Search
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-quiet"
        />
        <Input placeholder={LABEL} maxLength={LONGEST_QUERY} className={`${BOX} pl-9`} />
      </div>
      <Popover className="z-30 w-(--trigger-width) animate-appear overflow-auto rounded-control bg-float p-1.5 shadow-dialog">
        <ListBox
          className="outline-none"
          renderEmptyState={() => <p className="px-2.5 py-1.5 text-quiet">{nothingListed()}</p>}
        >
          {GROUPS.map(({ kind, title }) => {
            const group = results?.[kind]
            return group?.items.length ? <ResultGroup key={kind} kind={kind} title={title} group={group} /> : null
          })}
        </ListBox>
      </Popover>
    </ComboBox>
  )
}

const ROW = 'flex items-baseline gap-2 rounded-lg px-2.5 py-1.5 outline-none'
// Drawn inside, so the list doesn't clip it. The fill alone is too faint to show what Enter opens.
const HIGHLIGHT =
  'cursor-pointer data-focused:bg-float-hover data-focused:outline-solid data-focused:outline-2 data-focused:-outline-offset-2 data-focused:outline-ink'

function ResultGroup({ kind, title, group }: { kind: string; title: string; group: FoundGroup }) {
  return (
    <ListBoxSection id={kind}>
      <Header className="px-2.5 pt-2 pb-1 text-small font-medium text-quiet">{title}</Header>
      {group.items.map((found) => (
        <Result key={found.id} address={`/${kind}/${found.id}`} found={found} />
      ))}
      {group.more > 0 && (
        <ListBoxItem
          id={`${kind}-more`}
          textValue={`${group.more} more`}
          isDisabled
          className={`${ROW} text-small text-quiet`}
        >
          {group.more} more
        </ListBoxItem>
      )}
    </ListBoxSection>
  )
}

function Result({ address, found }: { address: string; found: Found }) {
  return (
    <ListBoxItem id={address} textValue={found.name} className={`${ROW} ${HIGHLIGHT}`}>
      <span className="truncate">{found.name}</span>
      {found.detail && <span className="ml-auto truncate text-small text-quiet">{found.detail}</span>}
    </ListBoxItem>
  )
}
