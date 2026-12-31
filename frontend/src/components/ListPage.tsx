import type { UseQueryResult } from '@tanstack/react-query'
import { Plus, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Kind } from '../api/hooks'
import { Button } from './Button'
import { ConfirmDelete } from './ConfirmDelete'
import { DataTable, useTableState, type Column, type Filter } from './DataTable'
import { EmptyState } from './EmptyState'
import { LoadError } from './LoadError'
import { Page, PageHeading } from './Page'

interface Props<Row> {
  title: string
  kind: Kind
  Icon: LucideIcon
  /** Said when there are no records yet. */
  empty: string
  records: UseQueryResult<Row[]>
  columns: Column<Row>[]
  searchIn: (row: Row) => (string | null)[]
  filter?: Filter<Row>
  /** The form for adding a record, or for editing the one given. */
  form: (props: { record?: Row; show: string; onClose: () => void }) => ReactNode
}

/** A table of every record of one kind, with everything needed to add, edit and delete them. */
export function ListPage<Row extends { id: number; name: string }>(props: Props<Row>) {
  const { title, kind, Icon, empty, records, columns, searchIn, filter, form } = props
  const state = useTableState()
  const [open, setOpen] = useState<{ record?: Row } | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const rows = records.data
  const add = () => setOpen({})

  return (
    <Page title={title}>
      {!rows && records.isError ? (
        <LoadError error={records.error} retry={() => void records.refetch()} />
      ) : (
        <PageHeading title={title}>
          {rows && rows.length > 0 && (
            <Button look="main" onClick={add}>
              <Plus size={16} aria-hidden />
              Add {kind}
            </Button>
          )}
        </PageHeading>
      )}
      {rows?.length === 0 && (
        <EmptyState Icon={Icon} title={`No ${kind}s yet`} text={empty} action={`Add ${kind}`} onAdd={add} />
      )}
      {rows && rows.length > 0 && (
        <DataTable
          label={title}
          rows={rows}
          columns={columns}
          searchIn={searchIn}
          state={state}
          filter={filter}
          pathOf={(row) => `/${kind}s/${row.id}`}
          onEdit={(record) => setOpen({ record })}
          onDelete={setDeleting}
        />
      )}
      {open && form({ record: open.record, show: state.show, onClose: () => setOpen(null) })}
      {deleting && <ConfirmDelete kind={kind} record={deleting} onClose={() => setDeleting(null)} />}
    </Page>
  )
}
