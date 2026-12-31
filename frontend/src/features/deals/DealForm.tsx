import { useRef, useState } from 'react'
import { useFormContext } from 'react-hook-form'
import { request } from '../../api/client'
import { useContacts, useRefresh } from '../../api/hooks'
import type { Contact, Deal, Organization, SavedDeal, Stage, StageName } from '../../api/types'
import { DateField, MoneyField, PercentField, readPercent, SelectField, TextField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { say } from '../../components/messages'
import { RecordPicker } from '../../components/RecordPicker'
import { useMeta } from '../../components/Shell'
import { linkTo, NOTHING, onlyChanges, picked, type Body, type Picked } from '../../lib/forms'
import { formatMoney, readMoney } from '../../lib/money'
import { OrganizationPicker } from '../organizations/OrganizationPicker'
import { customerNews } from './news'

interface Values {
  name: string
  organization: Picked
  main_contact: Picked
  stage: StageName
  value: string
  probability: string
  close_date: string | null
}

/** What a new deal starts with. */
interface Start {
  stage?: StageName
  organization?: Pick<Organization, 'id' | 'name'>
  main_contact?: Pick<Contact, 'id' | 'name' | 'organization_id' | 'organization_name'>
}

interface Props {
  /** The deal to edit, or nothing to add one. */
  deal?: Deal
  start?: Start
  onClose: () => void
}

export function DealForm({ deal, start, onClose }: Props) {
  const { stages, today } = useMeta()
  const refresh = useRefresh()
  // Kept from when the form opened, so a change made elsewhere isn't overwritten.
  const [defaults] = useState(() => (deal ? valuesOf(deal) : startingValues(start ?? {}, stages, today)))

  const save = (values: Values) => {
    const body = toBody(values)
    return deal
      ? request<SavedDeal>('PATCH', `/deals/${deal.id}`, toChanges(body, toBody(defaults)))
      : request<SavedDeal>('POST', '/deals', body)
  }

  return (
    <FormDialog
      title={deal ? 'Edit deal' : 'Add deal'}
      action={deal ? 'Save deal' : 'Add deal'}
      defaults={defaults}
      save={save}
      onSaved={(saved) => {
        say(`${saved.deal.name} ${deal ? 'saved' : 'added'}.${customerNews(saved)}`)
        void refresh()
      }}
      onClose={onClose}
    >
      <Fields start={defaults} isNew={!deal} />
    </FormDialog>
  )
}

function valuesOf(deal: Deal): Values {
  return {
    name: deal.name,
    organization: picked(deal.organization_id, deal.organization_name),
    main_contact: picked(deal.main_contact_id, deal.main_contact_name),
    stage: deal.stage,
    value: deal.value === null ? '' : formatMoney(deal.value),
    probability: String(deal.probability),
    close_date: deal.close_date,
  }
}

function startingValues({ stage, organization, main_contact }: Start, stages: Stage[], today: string): Values {
  const first = stages.find((s) => s.name === stage) ?? stages[0]!
  return {
    name: '',
    organization: organization
      ? picked(organization.id, organization.name)
      : picked(main_contact?.organization_id ?? null, main_contact?.organization_name ?? null),
    main_contact: main_contact ? picked(main_contact.id, main_contact.name) : NOTHING,
    stage: first.name,
    value: '',
    probability: String(first.probability),
    close_date: first.open ? null : today,
  }
}

function Fields({ start, isNew }: { start: Values; isNew: boolean }) {
  const { stages, today } = useMeta()
  const { getValues, setValue, watch } = useFormContext<Values>()
  const contacts = useContacts().data ?? []
  const stage = watch('stage')
  const closed = !stages.find((s) => s.name === stage)!.open
  // What the form had at the stage it opened with, put back if that stage is chosen again
  const atStart = useRef({ probability: start.probability, close_date: start.close_date })
  // The date from before Won or Lost filled in today's. A new deal added there never had one.
  const dateWhileOpen = useRef(isNew && closed ? null : start.close_date)

  const onStage = (name: string) => {
    const next = stages.find((s) => s.name === name)!
    const [probability, close_date] = getValues(['probability', 'close_date'])
    const leavingStart = stage === start.stage
    if (leavingStart) atStart.current = { probability, close_date }
    if (!closed || (leavingStart && !isNew)) dateWhileOpen.current = close_date

    const back = next.name === start.stage ? atStart.current : null
    const filledIn = { shouldDirty: true, shouldValidate: true }
    setValue('probability', back?.probability ?? String(next.probability), filledIn)
    if (!next.open) setValue('close_date', back?.close_date ?? today, filledIn)
    else if (closed) setValue('close_date', dateWhileOpen.current, filledIn)
  }

  const onMainContact = (id: number) => {
    const contact = contacts.find((c) => c.id === id)
    if (getValues('organization').text.trim() === '' && contact?.organization_id) {
      setValue('organization', picked(contact.organization_id, contact.organization_name), { shouldDirty: true })
    }
  }

  return (
    <>
      <TextField name="name" label="Name" required />
      <div data-half>
        <RecordPicker
          name="main_contact"
          label="Main contact"
          choices={contacts.map((c) => ({ id: c.id, name: c.name, detail: c.organization_name ?? c.job_title }))}
          onPicked={(choice) => onMainContact(choice.id)}
        />
      </div>
      <div data-half>
        <OrganizationPicker />
      </div>
      <div data-half>
        <SelectField name="stage" label="Stage" required options={stages.map((s) => s.name)} onPicked={onStage} />
      </div>
      <div data-half>
        <MoneyField name="value" label="Value" />
      </div>
      <div data-half>
        <PercentField name="probability" label="Probability of close" readOnly={closed} />
      </div>
      <div data-half>
        <DateField name="close_date" label="Close date" />
      </div>
    </>
  )
}

/** A new stage always goes with its probability and date, so what was on the form is what's saved. */
function toChanges(body: Body, before: Body): Body {
  const { stage, probability, close_date } = body
  return { ...onlyChanges(body, before), ...(stage !== before.stage && { stage, probability, close_date }) }
}

function toBody(values: Values): Body {
  const value = readMoney(values.value)
  return {
    name: values.name,
    ...linkTo('organization', values.organization),
    ...linkTo('main_contact', values.main_contact),
    stage: values.stage,
    value: 'value' in value ? value.value : null,
    probability: readPercent(values.probability),
    close_date: values.close_date,
  }
}
