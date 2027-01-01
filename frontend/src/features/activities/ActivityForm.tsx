import { useEffect, useState } from 'react'
import { FormProvider, useFormContext } from 'react-hook-form'
import { request } from '../../api/client'
import { useRefresh } from '../../api/hooks'
import type { ActivityType, Entry } from '../../api/types'
import { Button } from '../../components/Button'
import { DateField, NotesField, TextField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { LeaveGuard } from '../../components/LeaveGuard'
import { say } from '../../components/messages'
import { Panel } from '../../components/Panel'
import { useMeta } from '../../components/Shell'
import { SaveProblem, useSavingForm } from '../../components/useSavingForm'
import { addDays } from '../../lib/format'
import { onlyChanges } from '../../lib/forms'
import { ACTIVITY_ICONS } from './icons'

const TYPES: ActivityType[] = ['Call', 'Note', 'Email']
const FOLLOW_UPS = [
  ['Tomorrow', 1],
  ['In 3 days', 3],
  ['Next week', 7],
] as const

type Values = {
  type: ActivityType
  description: string
  happened_on: string | null
  follow_up_on: string | null
  next_step: string
}

/** The form that's always open above a timeline. */
export function LogActivity({ on }: { on: { contact_id: number } | { deal_id: number } }) {
  const { today } = useMeta()
  const refresh = useRefresh()
  const [defaults] = useState<Values>({
    type: 'Call',
    description: '',
    happened_on: today,
    follow_up_on: null,
    next_step: '',
  })
  const { form, props, problem } = useSavingForm<Values, Entry>({
    defaults,
    save: (values) => request('POST', '/activities', { ...on, ...values }),
    onSaved: ({ type }, form) => {
      form.reset({ ...defaults, happened_on: today })
      say(`${type} logged.`)
      void refresh()
    },
  })
  const { type, description, next_step } = form.watch()

  // A page can stay open past midnight. A date chosen by hand is kept.
  const choseDate = form.formState.dirtyFields.happened_on
  useEffect(() => {
    if (!choseDate) form.resetField('happened_on', { defaultValue: today })
  }, [today, choseDate, form])

  return (
    <Panel title="Log an activity">
      <FormProvider {...form}>
        <form {...props} className="grid gap-3.5">
          <Fields />
          <SaveProblem text={problem} />
          <Button look="main" type="submit" aria-disabled={form.formState.isSubmitting} className="justify-self-end">
            {form.formState.isSubmitting ? 'Saving' : `Log ${type.toLowerCase()}`}
          </Button>
        </form>
      </FormProvider>
      {(description.trim() || next_step.trim()) && <LeaveGuard />}
    </Panel>
  )
}

export function EditActivity({ activity, onClose }: { activity: Entry; onClose: () => void }) {
  const refresh = useRefresh()
  const [defaults] = useState<Values>({
    type: activity.type!,
    description: activity.description!,
    happened_on: activity.on,
    follow_up_on: activity.follow_up_on,
    next_step: activity.next_step ?? '',
  })
  return (
    <FormDialog<Values, Entry>
      title={`Edit ${activity.type!.toLowerCase()}`}
      action="Save changes"
      defaults={defaults}
      save={(values) => request('PATCH', `/activities/${activity.id}`, onlyChanges(values, defaults))}
      onSaved={({ type }) => {
        say(`${type} saved.`)
        void refresh()
      }}
      onClose={onClose}
    >
      <Fields />
    </FormDialog>
  )
}

function Fields() {
  const { today } = useMeta()
  const { register, setValue, watch } = useFormContext<Values>()
  const followUp = watch('follow_up_on')
  // Cleared along with its date, so an old next step never comes back with a new one
  useEffect(() => {
    if (followUp === null) setValue('next_step', '', { shouldDirty: true })
  }, [followUp, setValue])

  return (
    <>
      <fieldset className="flex gap-1">
        <legend className="sr-only">Type</legend>
        {TYPES.map((type) => {
          const Icon = ACTIVITY_ICONS[type]
          return (
            <label
              key={type}
              className="flex cursor-pointer items-center gap-2 rounded-control px-3.5 py-2 font-medium text-quiet hover:bg-well has-checked:bg-ink has-checked:text-on-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
            >
              <input type="radio" value={type} {...register('type')} className="sr-only" />
              <Icon size={15} aria-hidden />
              {type}
            </label>
          )
        })}
      </fieldset>
      <NotesField name="description" label="What happened?" required first />
      <DateField name="happened_on" label="Date" className="max-w-52" />
      <fieldset>
        <legend className="mb-1 text-small font-medium">Follow up</legend>
        <div className="flex flex-wrap items-start gap-2">
          {FOLLOW_UPS.map(([name, days]) => {
            const date = addDays(today, days)
            return (
              <button
                key={name}
                type="button"
                aria-pressed={followUp === date}
                onClick={() => setValue('follow_up_on', date, { shouldDirty: true, shouldValidate: true })}
                className="rounded-control bg-well px-3.5 py-2 font-medium whitespace-nowrap hover:bg-mist aria-pressed:bg-ink aria-pressed:text-on-ink"
              >
                {name}
              </button>
            )
          })}
          <DateField name="follow_up_on" label="Follow-up date" hideLabel className="w-52" />
        </div>
      </fieldset>
      {followUp !== null && <TextField name="next_step" label="Next step" placeholder="What needs doing?" />}
    </>
  )
}
