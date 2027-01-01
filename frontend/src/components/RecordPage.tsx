import type { UseQueryResult } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import type { Kind } from '../api/hooks'
import type { Attributed } from '../api/types'
import { Attribution } from './Attribution'
import { Button } from './Button'
import { ConfirmDelete } from './ConfirmDelete'
import { RECORD_DELETED } from './LeaveGuard'
import { LoadError } from './LoadError'
import { NotFound } from './NotFound'
import { Page, PageHeading } from './Page'

type Named = Attributed & { id: number; name: string }

interface Props<T> {
  kind: Kind
  useRecord: (id: number) => UseQueryResult<T>
  /** Shown after the name, such as a contact's status. */
  labels?: (record: T) => ReactNode
  form: (record: T, onClose: () => void) => ReactNode
  children: (record: T) => ReactNode
}

/** The page of the one record in the address. */
export function RecordPage<T extends Named>(props: Props<T>) {
  const { id = '' } = useParams()
  return /^\d{1,15}$/.test(id) ? <Loaded key={id} id={Number(id)} {...props} /> : <Gone kind={props.kind} />
}

function Loaded<T extends Named>({ id, kind, useRecord, labels, form, children }: Props<T> & { id: number }) {
  const query = useRecord(id)
  const navigate = useNavigate()
  const [open, setOpen] = useState<'form' | 'delete' | null>(null)
  const close = () => setOpen(null)
  const record = query.data

  if (query.error instanceof ApiError && query.error.status === 404) return <Gone kind={kind} />
  if (!record) {
    return (
      <Page title="Accountable">
        {query.isError && <LoadError error={query.error} retry={() => void query.refetch()} />}
      </Page>
    )
  }
  return (
    <Page title={record.name}>
      <PageHeading
        title={
          <>
            {record.name}
            {labels && (
              <span className="ml-3 inline-flex gap-1.5 align-middle text-base tracking-normal">{labels(record)}</span>
            )}
          </>
        }
      >
        <Button onClick={() => setOpen('form')}>
          <Pencil size={15} aria-hidden />
          Edit
        </Button>
        <Button onClick={() => setOpen('delete')} className="hover:bg-raspberry-deep hover:text-white">
          <Trash2 size={15} aria-hidden />
          Delete
        </Button>
      </PageHeading>
      <Attribution added_by={record.added_by} changed_by={record.changed_by} />
      {children(record)}
      {open === 'form' && form(record, close)}
      {open === 'delete' && (
        <ConfirmDelete
          kind={kind}
          record={record}
          onClose={close}
          onDeleted={() => void navigate(`/${kind}s`, { replace: true, state: RECORD_DELETED })}
        />
      )}
    </Page>
  )
}

function Gone({ kind }: { kind: Kind }) {
  return (
    <NotFound
      title={`This ${kind} no longer exists`}
      message="It may have been deleted, or the address may be wrong."
      to={`/${kind}s`}
      back={`See all ${kind}s`}
    />
  )
}
