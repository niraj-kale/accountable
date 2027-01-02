import { ChevronDown, Plus } from 'lucide-react'
import { useId, useMemo, type KeyboardEvent } from 'react'
import { Button as AriaButton, ComboBox, Input, ListBox, ListBoxItem, Popover } from 'react-aria-components'
import { useController } from 'react-hook-form'
import { NOTHING, picked, type Picked } from '../lib/forms'
import { matcher, simplify } from '../lib/search'
import { BOX, Problem } from './fields'

export interface Choice {
  id: number
  name: string
  /** Tells apart two records with the same name. */
  detail: string | null
}

interface Props {
  name: string
  label: string
  choices: Choice[]
  onPicked?: (choice: Choice) => void
  className?: string
}

const SHOWN = 50
const ADD = 'add'

/** Finds a record by typing part of its name, or adds a new one along with the form. */
export function RecordPicker({ name, label, choices, onPicked, className }: Props) {
  const id = useId()
  const {
    field: { value: held, onChange, ref },
    fieldState,
  } = useController({
    name,
    rules: {
      validate: ({ id, text, isNew }: Picked) =>
        text.trim() === '' || id !== null || isNew || 'Choose a name from the list, or choose Add to create it.',
    },
  })
  const value = held as Picked
  const typed = value.text.trim()
  const settled = value.id !== null || value.isNew
  const problem = fieldState.error?.message

  const options = useMemo(() => {
    // Once something is chosen, opening the list shows everything again.
    const matches = matcher(settled ? '' : typed)
    const found = choices
      .filter((choice) => matches([choice.name, choice.detail]))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, SHOWN)
      .map((choice) => ({ key: String(choice.id), ...choice }))
    if (typed && !settled) found.push({ key: ADD, id: 0, name: `Add "${typed}"`, detail: null })
    return found
  }, [choices, typed, settled])

  const choose = (key: string) => {
    if (key === ADD) {
      onChange({ id: null, text: typed, isNew: true } satisfies Picked)
      return
    }
    const choice = choices.find((c) => String(c.id) === key)
    if (!choice) return
    onChange(picked(choice.id, choice.name))
    onPicked?.(choice)
  }

  /** Someone who types a whole name and moves on means that record, if there's only one. */
  const settle = (): boolean => {
    if (settled || !typed) return false
    const same = choices.filter((choice) => simplify(choice.name) === simplify(typed))
    if (same.length !== 1) return false
    choose(String(same[0]!.id))
    return true
  }

  /**
   * Enter means the same, unless the arrow keys are on an option. This looks before the list does,
   * because the list closes on Enter and would open again when the name is filled in.
   */
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    const onOption = (event.target as HTMLElement).hasAttribute('aria-activedescendant')
    if (event.key !== 'Enter' || onOption || !settle()) return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <ComboBox
      allowsCustomValue
      // The list decides whether to open before it has built its options. So with nothing to list
      // until now, a pasted name would leave it closed.
      allowsEmptyCollection={typed !== ''}
      menuTrigger="input"
      items={options}
      defaultFilter={() => true}
      inputValue={value.text}
      onInputChange={(text) => {
        if (text !== value.text) onChange({ ...NOTHING, text })
      }}
      // The list closes when this changes.
      selectedKey={value.isNew ? ADD : value.id === null ? null : String(value.id)}
      onSelectionChange={(key) => {
        if (key !== null) choose(String(key))
      }}
      onBlur={settle}
      isInvalid={problem !== undefined}
      aria-labelledby={`${id}-label`}
      className={className}
    >
      <span id={`${id}-label`} className="mb-1 block text-small font-medium">
        {label}
      </span>
      <div className="relative" onKeyDownCapture={onKeyDownCapture}>
        <Input
          ref={ref}
          aria-describedby={problem ? `${id}-problem` : undefined}
          placeholder="Type a name"
          className={`${BOX} pr-9`}
        />
        <AriaButton className="absolute top-1 right-1 grid size-8 cursor-pointer place-items-center rounded-lg text-quiet hover:bg-well">
          <ChevronDown size={16} aria-hidden />
        </AriaButton>
      </div>
      {value.isNew && <p className="mt-1 text-small text-quiet">{value.text} will be added when you save.</p>}
      <Problem id={id} text={problem} />
      <Popover className="z-30 w-(--trigger-width) animate-appear overflow-auto rounded-control bg-float p-1.5 shadow-dialog">
        <ListBox<(typeof options)[number]> className="max-h-64 overflow-auto outline-none">
          {(option) => (
            <ListBoxItem
              id={option.key}
              textValue={option.name}
              className="flex cursor-pointer items-baseline gap-2 rounded-lg px-2.5 py-1.5 outline-none data-focused:bg-float-hover"
            >
              {option.key === ADD && <Plus size={14} aria-hidden className="shrink-0 self-center" />}
              <span className="truncate">{option.name}</span>
              {option.detail && <span className="ml-auto truncate text-small text-quiet">{option.detail}</span>}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  )
}
