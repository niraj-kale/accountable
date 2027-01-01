import { CalendarDate, parseDate } from '@internationalized/date'
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  I18nProvider,
  Popover,
} from 'react-aria-components'
import { useController, useFormContext } from 'react-hook-form'
import { readMoney } from '../lib/money'
import { useMeta } from './Shell'

const OUTLINE = 'w-full rounded-control border border-field bg-panel'
export const BOX = `${OUTLINE} px-3 py-2 aria-invalid:border-raspberry-deep [&[readonly]]:bg-page`

interface FieldProps {
  name: string
  label: string
  required?: boolean
  placeholder?: string
  className?: string
}

interface FrameProps {
  id: string
  label: string
  required?: boolean
  problem?: string
  className?: string
  children: ReactNode
}

/** A label above, and what's wrong below. */
export function Frame({ id, label, required, problem, className = '', children }: FrameProps) {
  return (
    <div className={className}>
      <label id={`${id}-label`} htmlFor={id} className="mb-1 block text-small font-medium">
        {label}
        {required && <span className="text-quiet"> (needed)</span>}
      </label>
      {children}
      <Problem id={id} text={problem} />
    </div>
  )
}

export function Problem({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={`${id}-problem`} className="mt-1 text-small font-medium text-alert">
      {text}
    </p>
  ) : null
}

export function useProblem(name: string): string | undefined {
  const { formState, getFieldState } = useFormContext()
  return getFieldState(name, formState).error?.message
}

type Check = (text: string) => string | undefined

function useInput(name: string, check?: Check) {
  const id = useId()
  const { register } = useFormContext()
  const problem = useProblem(name)
  return {
    id,
    problem,
    input: {
      id,
      ...register(name, { validate: check && ((text: string) => check(text) ?? true) }),
      'aria-invalid': problem ? true : undefined,
      'aria-describedby': problem ? `${id}-problem` : undefined,
    },
  }
}

interface TextProps extends FieldProps {
  type?: 'text' | 'email' | 'tel'
}

export function TextField({ name, label, required, placeholder, className, type = 'text' }: TextProps) {
  const { id, problem, input } = useInput(name)
  return (
    <Frame id={id} label={label} required={required} problem={problem} className={className}>
      {/* Not type="email", which refuses to submit with a message of the browser's own. */}
      <input {...input} type="text" inputMode={type} autoComplete="off" placeholder={placeholder} className={BOX} />
    </Frame>
  )
}

export function NotesField({ name, label, required, className, placeholder, first }: FieldProps & { first?: boolean }) {
  const { id, problem, input } = useInput(name)
  return (
    <Frame id={id} label={label} required={required} problem={problem} className={className}>
      <textarea {...input} data-first={first} rows={3} placeholder={placeholder} className={`${BOX} block resize-y`} />
    </Frame>
  )
}

const moneyProblem: Check = (text) => {
  const read = readMoney(text)
  return 'problem' in read ? read.problem : undefined
}

export function MoneyField({ name, label, className }: FieldProps) {
  const { id, problem, input } = useInput(name, moneyProblem)
  return (
    <Frame id={id} label={label} problem={problem} className={className}>
      <input
        {...input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="$0"
        className={`${BOX} figures`}
      />
    </Frame>
  )
}

const percentProblem: Check = (text) => {
  const typed = text.replace(/[\s%]/g, '')
  return typed === '' || (/^\d+$/.test(typed) && Number(typed) <= 100) ? undefined : 'Use a whole number from 0 to 100.'
}

export function readPercent(text: string): number | null {
  const typed = text.replace(/[\s%]/g, '')
  return typed === '' ? null : Number(typed)
}

export function PercentField({ name, label, className, readOnly }: FieldProps & { readOnly?: boolean }) {
  const { id, problem, input } = useInput(name, percentProblem)
  return (
    <Frame id={id} label={label} problem={problem} className={className}>
      <div className="relative">
        <input
          {...input}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          readOnly={readOnly}
          className={`${BOX} figures pr-8`}
        />
        <span aria-hidden className="absolute top-2 right-3 text-quiet">
          %
        </span>
      </div>
    </Frame>
  )
}

interface SelectProps extends FieldProps {
  options: readonly string[]
  onPicked?: (value: string) => void
}

export function SelectField({ name, label, required, options, onPicked, className }: SelectProps) {
  const { id, problem, input } = useInput(name)
  return (
    <Frame id={id} label={label} required={required} problem={problem} className={className}>
      <div className="relative">
        <select
          {...input}
          onChange={(event) => {
            void input.onChange(event)
            onPicked?.(event.target.value)
          }}
          className={`${BOX} appearance-none pr-9`}
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute top-3 right-3 text-quiet" />
      </div>
    </Frame>
  )
}

interface DateProps extends FieldProps {
  /** For when the fields around it already say what it is. */
  hideLabel?: boolean
}

/** A date can't undo its own typing, so the browser would undo what was typed in another field instead. */
function ignoreUndo(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') event.preventDefault()
}

const NO_SUCH_DAY = "There's no such date. Check the day."

/**
 * The day the picker will put in place of one that doesn't exist, such as 2/31, once its parts are
 * left. Otherwise a click on Save would save that day without anyone having seen it.
 */
function movedDay(box: Element): string | null {
  const typed = [...box.querySelectorAll('[role=spinbutton]:not([data-placeholder])')]
  const [month, day, year] = typed.map((part) => Number(part.textContent))
  if (typed.length < 3) return null
  const moved = new CalendarDate(year!, month!, day!)
  return moved.day === day ? null : moved.toString()
}

/**
 * What's wrong with a date as its parts show it. The picker keeps a date to itself while a part is
 * missing, or if there's no such day, so what the form has can be an earlier one.
 */
function dateProblem(box: HTMLElement | null, date: string | null): string | undefined {
  const parts = [...(box?.querySelectorAll('[role=spinbutton]') ?? [])]
  const typed = parts.filter((part) => !part.hasAttribute('data-placeholder'))
  if (typed.length === 0) return undefined
  if (typed.length < parts.length) return 'Finish the date, or clear it.'
  const [year, month, day] = (date ?? '').split('-').map(Number)
  const shown = typed.map((part) => Number(part.textContent)).join('/')
  return shown === `${month}/${day}/${year}` ? undefined : NO_SUCH_DAY
}

/** Whether any date in a form shows something the form doesn't have, such as half a date. */
export function hasUnfinishedDate(form: HTMLElement | null): boolean {
  const boxes = form?.querySelectorAll<HTMLElement>('[data-date]') ?? []
  return [...boxes].some((box) => dateProblem(box, box.dataset.date || null) !== undefined)
}

function toDate(value: string | null) {
  return value ? parseDate(value) : null
}

/** Typed a part at a time or picked from a calendar. The value is text such as 2026-12-31, or null. */
export function DateField({ name, label, className, hideLabel }: DateProps) {
  const id = useId()
  const { today } = useMeta()
  const parts = useRef<HTMLDivElement>(null)
  const [clears, setClears] = useState(0)
  const moved = useRef<string | null>(null)
  const { field, fieldState } = useController({
    name,
    rules: {
      validate: async (date: string | null) => {
        // The parts are drawn just after the date changes.
        await new Promise((drawn) => setTimeout(drawn))
        // Said once. By then the day it was moved to is there to see.
        const unseen = date !== null && date === moved.current
        moved.current = null
        return dateProblem(parts.current, date) ?? (unseen ? NO_SUCH_DAY : true)
      },
    },
  })
  const value = field.value as string | null
  const problem = fieldState.error?.message

  // The picker draws the whole date again when it's given a new object, even for the same day. That
  // would put back a part being deleted, so it gets one only when a date is typed, picked or filled in.
  const { watch } = useFormContext()
  const [picker, setPicker] = useState(() => ({ value, date: toDate(value) }))
  if (picker.value !== value) setPicker({ value, date: toDate(value) })
  useEffect(() => {
    const { unsubscribe } = watch((values, { name: changed }) => {
      if (changed === name) setPicker({ value: values[name], date: toDate(values[name]) })
    })
    return unsubscribe
  }, [watch, name])

  const clear = () => {
    // A half-typed date has no value to take away, so the picker is replaced with an empty one.
    flushSync(() => setClears(clears + 1))
    field.onChange(null)
    parts.current?.querySelector<HTMLElement>('[role=spinbutton]')?.focus()
  }

  return (
    <I18nProvider locale="en-US">
      <DatePicker
        key={clears}
        value={picker.date}
        onChange={(next) => field.onChange(next?.toString() ?? null)}
        placeholderValue={parseDate(today)}
        isInvalid={problem !== undefined}
        aria-labelledby={`${id}-label`}
        aria-describedby={problem ? `${id}-problem` : undefined}
        className={className}
      >
        <span id={`${id}-label`} className={hideLabel ? 'sr-only' : 'mb-1 block text-small font-medium'}>
          {label}
        </span>
        <Group
          ref={parts}
          data-date={value ?? ''}
          onKeyDownCapture={ignoreUndo}
          onBlurCapture={(event) => {
            moved.current = movedDay(event.currentTarget)
          }}
          onFocusCapture={() => {
            moved.current = null
          }}
          className={`${OUTLINE} group/date flex items-center pr-1 pl-2.5 has-[[role=spinbutton]:focus]:outline-2 has-[[role=spinbutton]:focus]:outline-ink ${problem ? 'border-raspberry-deep' : ''}`}
        >
          <DateInput
            className="figures mr-auto flex py-2"
            ref={(element) =>
              field.ref({ focus: () => element?.querySelector<HTMLElement>('[role=spinbutton]')?.focus() })
            }
          >
            {(segment) => (
              <DateSegment
                segment={segment}
                className="rounded-sm px-0.5 outline-none focus:bg-ink focus:text-on-ink data-placeholder:text-quiet data-placeholder:focus:text-on-ink"
              />
            )}
          </DateInput>
          {/* There as soon as any part is typed. Only the parts themselves know that. */}
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={clear}
            className="hidden size-7 place-items-center rounded-lg text-quiet group-has-[[role=spinbutton]:not([data-placeholder])]/date:grid hover:bg-well hover:text-ink"
          >
            <X size={15} aria-hidden />
          </button>
          <AriaButton
            aria-label={`Choose ${label.toLowerCase()}`}
            className="grid size-7 cursor-pointer place-items-center rounded-lg text-quiet outline-offset-2 hover:bg-well hover:text-ink focus-visible:outline-2"
          >
            <CalendarIcon size={16} aria-hidden />
          </AriaButton>
        </Group>
        <Problem id={id} text={problem} />
        <Popover data-calendar className="z-30 animate-appear rounded-panel bg-float p-4 shadow-dialog">
          <Dialog className="outline-none">
            <Calendar>
              <header className="mb-2 flex items-center justify-between">
                <AriaButton
                  slot="previous"
                  className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-float-hover"
                >
                  <ChevronLeft size={16} aria-hidden />
                </AriaButton>
                <Heading className="font-semibold" />
                <AriaButton
                  slot="next"
                  className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-float-hover"
                >
                  <ChevronRight size={16} aria-hidden />
                </AriaButton>
              </header>
              <CalendarGrid className="figures text-small">
                {(date) => (
                  <CalendarCell
                    date={date}
                    className={`grid size-8.5 cursor-pointer place-items-center rounded-lg outline-offset-1 hover:bg-float-hover focus-visible:outline-2 data-outside-month:hidden data-selected:bg-ink data-selected:text-on-ink ${date.toString() === today ? 'font-bold underline underline-offset-4' : ''}`}
                  />
                )}
              </CalendarGrid>
            </Calendar>
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  )
}
