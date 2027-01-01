import { useState, type ReactNode } from 'react'
import { FormProvider, type FieldValues } from 'react-hook-form'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { hasUnfinishedDate } from './fields'
import { LeaveGuard, LeaveQuestion } from './LeaveGuard'
import { SaveProblem, useFocusFirst, useSavingForm } from './useSavingForm'

interface Props<Values extends FieldValues, Saved> {
  title: string
  /** What the main button says, such as "Add contact". */
  action: string
  defaults: Values
  save: (values: Values) => Promise<Saved>
  onSaved?: (saved: Saved) => void
  onClose: () => void
  children: ReactNode
}

/** The form for adding or editing a record. Fields go two to a line when marked with `data-half`. */
export function FormDialog<Values extends FieldValues, Saved>(props: Props<Values, Saved>) {
  const { title, action, defaults, save, onSaved, onClose, children } = props
  const [asking, setAsking] = useState(false)
  const {
    form,
    props: formProps,
    problem,
  } = useSavingForm<Values, Saved>({
    defaults,
    save,
    onSaved: (saved) => {
      onClose()
      onSaved?.(saved)
    },
  })
  const { isDirty, isSubmitting } = form.formState
  useFocusFirst(formProps.ref)

  // Half a date isn't one of the form's values yet, so the form doesn't count it as a change.
  const hasChanges = () => isDirty || hasUnfinishedDate(formProps.ref.current)
  const close = () => (hasChanges() ? setAsking(true) : onClose())
  return (
    <Dialog title={title} onClose={close}>
      <FormProvider {...form}>
        <form {...formProps}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 *:col-span-2 *:min-w-0 *:data-half:col-span-1">
            {children}
          </div>
          <SaveProblem text={problem} />
          <div className="mt-6 flex justify-end gap-2.5">
            <Button onClick={close}>Cancel</Button>
            <Button look="main" type="submit" aria-disabled={isSubmitting}>
              {isSubmitting ? 'Saving' : action}
            </Button>
          </div>
        </form>
      </FormProvider>
      <LeaveGuard when={hasChanges} />
      {asking && <LeaveQuestion onStay={() => setAsking(false)} onLeave={onClose} />}
    </Dialog>
  )
}
