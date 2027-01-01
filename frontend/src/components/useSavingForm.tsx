import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form'
import { ApiError, messageOf } from '../api/client'

interface Options<Values extends FieldValues, Saved> {
  defaults: Values
  save: (values: Values) => Promise<Saved>
  /** Called once it's saved, before anything else can be pressed. */
  onSaved: (saved: Saved, form: UseFormReturn<Values>) => void
}

interface SavingForm<Values extends FieldValues> {
  form: UseFormReturn<Values>
  /** For the <form> element. */
  props: {
    ref: RefObject<HTMLFormElement | null>
    noValidate: true
    onSubmit: (event: FormEvent) => void
    onKeyDownCapture: (event: KeyboardEvent<HTMLFormElement>) => void
  }
  /** Why the last save failed, for problems that don't belong to one field. */
  problem: string | null
}

/** The API's names for fields that are one box on the form. */
const BOX_FOR: Record<string, string> = {
  organization_id: 'organization',
  new_organization: 'organization',
  main_contact_id: 'main_contact',
  new_main_contact: 'main_contact',
}

/** In milliseconds. A little longer than the gap in a double click. */
const PRESSED_AGAIN = 500

/** A form that saves once however often Enter is pressed, and keeps what was typed if saving fails. */
export function useSavingForm<Values extends FieldValues, Saved>(options: Options<Values, Saved>): SavingForm<Values> {
  const { defaults, save, onSaved } = options
  const form = useForm<Values>({ defaultValues: defaults as DefaultValues<Values> })
  const element = useRef<HTMLFormElement>(null)
  const saving = useRef(false)
  const lastPress = useRef(-Infinity)
  const { isDirty } = form.formState
  const [problem, setProblem] = useState<string | null>(null)

  const showProblem = (error: unknown) => {
    const other: string[] = []
    let first = true
    for (const [field, message] of Object.entries(error instanceof ApiError ? error.fields : {})) {
      const box = BOX_FOR[field] ?? field
      if (box in defaults) {
        form.setError(box as Path<Values>, { message }, { shouldFocus: first })
        first = false
      } else {
        other.push(message)
      }
    }
    setProblem(other.length > 0 ? other.join(' ') : messageOf(error))
  }

  const saveValues = async (values: Values) => {
    setProblem(null)
    let saved: Saved
    try {
      saved = await save(values)
    } catch (error) {
      showProblem(error)
      return
    }
    onSaved(saved, form)
    lastPress.current = performance.now()
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving.current) return
    // A form that stays open is emptied once it's saved, so another quick press would find nothing typed.
    if (!isDirty && performance.now() - lastPress.current < PRESSED_AGAIN) {
      lastPress.current = performance.now()
      return
    }
    saving.current = true
    try {
      await form.handleSubmit(saveValues)(event)
    } finally {
      saving.current = false
    }
  }

  /** Enter also saves from a date, a list and, with Ctrl or Cmd, from notes. Date fields keep keys to themselves, so this looks first. */
  const onKeyDownCapture = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Enter') return
    const target = event.target as HTMLElement
    const inText = target.tagName === 'TEXTAREA' && (event.metaKey || event.ctrlKey)
    if (!inText && target.getAttribute('role') !== 'spinbutton' && target.tagName !== 'SELECT') return
    event.preventDefault()
    element.current?.requestSubmit()
  }

  return {
    form,
    props: { ref: element, noValidate: true, onSubmit: (event) => void onSubmit(event), onKeyDownCapture },
    problem,
  }
}

export function useFocusFirst(form: RefObject<HTMLFormElement | null>): void {
  useEffect(() => {
    const first =
      form.current?.querySelector<HTMLElement>('[data-first]') ??
      form.current?.querySelector<HTMLElement>('input, textarea, select')
    first?.focus()
  }, [form])
}

export function SaveProblem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="mt-4 rounded-control bg-raspberry-deep px-3.5 py-2.5 font-medium text-white">
      {text}
    </p>
  ) : null
}
