import {
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { matcher } from '../lib/search'
import { Button, IconButton } from './Button'

const PAGE_SIZE = 50
const ALL = 'All'

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
})
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export interface Column<Row> {
  id: string
  name: string
  /** What the column sorts by, and shows unless `show` says otherwise. Blanks always sort last. */
  value: (row: Row) => string | number | null
  show?: (row: Row) => ReactNode
  /** Lined up on the right, in the font for figures. */
  number?: boolean
  /** Its share of the table's width. */
  width?: number
}

export interface Filter<Row> {
  name: string
  options: readonly string[]
  of: (row: Row) => string
}

/** Everything about a table that its address keeps, so Back returns to the same view. */
export interface TableState {
  search: string
  show: string
  sort: string
  descending: boolean
  /** Counted from 1. */
  page: number
}

function read(params: URLSearchParams): TableState {
  const sort = params.get('sort') ?? 'name'
  return {
    search: params.get('q') ?? '',
    show: params.get('show') ?? ALL,
    sort: sort.replace(/^-/, ''),
    descending: sort.startsWith('-'),
    page: Math.max(1, Number.parseInt(params.get('page') ?? '1') || 1),
  }
}

function write({ search, show, sort, descending, page }: TableState): string {
  const params = new URLSearchParams()
  if (search) params.set('q', search)
  if (show !== ALL) params.set('show', show)
  if (sort !== 'name' || descending) params.set('sort', `${descending ? '-' : ''}${sort}`)
  if (page > 1) params.set('page', String(page))
  return params.toString()
}

export function useTableState() {
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState(() => read(params))
  // The address catches up a moment after typing, so changes made here are told apart from others.
  const written = useRef({ last: params.toString(), earlier: new Set<string>() })

  useEffect(() => {
    const address = params.toString()
    const { last, earlier } = written.current
    if (address === last) earlier.clear()
    else if (!earlier.has(address)) {
      written.current = { last: address, earlier: new Set() }
      setState(read(params))
    }
  }, [params])

  const change = (changes: Partial<TableState>) => {
    const next = { ...state, page: 1, ...changes }
    setState(next)
    written.current.earlier.add(written.current.last)
    written.current.last = write(next)
    setParams(written.current.last, { replace: true, preventScrollReset: true })
  }
  return { ...state, change }
}

interface Props<Row> {
  /** The plural name of what's in the table, such as "Deals". */
  label: string
  rows: Row[]
  columns: Column<Row>[]
  searchIn: (row: Row) => (string | null)[]
  state: ReturnType<typeof useTableState>
  filter?: Filter<Row>
  pathOf: (row: Row) => string
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function DataTable<Row extends { id: number; name: string }>(props: Props<Row>) {
  const { label, rows, columns, searchIn, state, filter, pathOf, onEdit, onDelete } = props
  const navigate = useNavigate()
  const things = label.toLowerCase()

  const show = filter?.options.includes(state.show) ? state.show : ALL
  const found = useMemo(() => {
    const matches = matcher(state.search)
    return rows.filter((row) => (show === ALL || filter?.of(row) === show) && matches(searchIn(row)))
  }, [rows, state.search, show, filter, searchIn])

  const definitions = useMemo(
    () =>
      columns.map(({ id, value }): ColumnDef<typeof features, Row> => ({
        id,
        accessorFn: (row) => value(row) ?? undefined,
        sortUndefined: 'last',
        sortFn: (a, b) => {
          const [left, right] = [a.getValue(id), b.getValue(id)]
          return typeof left === 'number' && typeof right === 'number'
            ? left - right
            : collator.compare(String(left), String(right))
        },
      })),
    [columns],
  )
  const sort = columns.some((column) => column.id === state.sort) ? state.sort : 'name'
  const lastPage = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const page = Math.min(state.page, lastPage)
  const table = useTable({
    features,
    data: found,
    columns: definitions,
    getRowId: (row) => String(row.id),
    state: {
      sorting: [{ id: sort, desc: state.descending }],
      pagination: { pageIndex: page - 1, pageSize: PAGE_SIZE },
    },
    autoResetPageIndex: false,
  })

  const openRow = (event: MouseEvent, row: Row) => {
    const onControl = (event.target as HTMLElement).closest('a, button')
    const selecting = window.getSelection()?.toString()
    if (!onControl && !selecting) navigate(pathOf(row))
  }

  return (
    <section aria-label={label} className="rounded-panel bg-panel pb-2">
      <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3">
        <div className="relative w-80">
          <Search size={16} aria-hidden className="absolute top-3 left-3 text-quiet" />
          <input
            type="search"
            aria-label={`Search ${things}`}
            placeholder={`Search ${things}`}
            value={state.search}
            onChange={(event) => state.change({ search: event.target.value })}
            className="w-full rounded-control border border-field py-2 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
          />
          {state.search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => state.change({ search: '' })}
              className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-lg text-quiet hover:bg-well"
            >
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
        {filter && (
          <FilterChoices rows={rows} filter={filter} chosen={show} choose={(name) => state.change({ show: name })} />
        )}
      </div>

      {found.length === 0 ? (
        <NothingFound
          things={things}
          search={state.search}
          show={show}
          clear={() => state.change({ search: '', show: ALL })}
        />
      ) : (
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="text-small text-quiet">
              {columns.map((column) => (
                <Heading
                  key={column.id}
                  column={column}
                  sorted={column.id === sort ? (state.descending ? 'descending' : 'ascending') : 'none'}
                  onSort={() => state.change({ sort: column.id, descending: column.id === sort && !state.descending })}
                />
              ))}
              <th className="w-22">
                <span className="sr-only">Edit or delete</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map(({ id, original: row }) => (
              <tr
                key={id}
                onClick={(event) => openRow(event, row)}
                className="group h-11 cursor-pointer border-t border-page transition-colors hover:bg-page"
              >
                {columns.map((column) => (
                  <Cell
                    key={column.id}
                    column={column}
                    row={row}
                    path={column.id === 'name' ? pathOf(row) : undefined}
                  />
                ))}
                <td className="pr-3">
                  <span className="flex justify-end gap-0.5">
                    <IconButton label={`Edit ${row.name}`} onClick={() => onEdit(row)}>
                      <Pencil size={15} aria-hidden />
                    </IconButton>
                    <IconButton
                      label={`Delete ${row.name}`}
                      onClick={() => onDelete(row)}
                      className="hover:text-raspberry-deep"
                    >
                      <Trash2 size={15} aria-hidden />
                    </IconButton>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {found.length > 0 && (
        <div className="flex h-11 items-center justify-end gap-2 px-4 text-small text-quiet">
          <span className="figures" role="status">
            {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, found.length)} of{' '}
            {found.length.toLocaleString('en-US')}
          </span>
          {lastPage > 1 && (
            <>
              <IconButton
                label="Previous page"
                disabled={page === 1}
                onClick={() => state.change({ page: page - 1 })}
                className="disabled:opacity-35"
              >
                <ChevronLeft size={17} aria-hidden />
              </IconButton>
              <IconButton
                label="Next page"
                disabled={page === lastPage}
                onClick={() => state.change({ page: page + 1 })}
                className="disabled:opacity-35"
              >
                <ChevronRight size={17} aria-hidden />
              </IconButton>
            </>
          )}
        </div>
      )}
    </section>
  )
}

interface HeadingProps<Row> {
  column: Column<Row>
  sorted: 'ascending' | 'descending' | 'none'
  onSort: () => void
}

function Heading<Row>({ column, sorted, onSort }: HeadingProps<Row>) {
  const Arrow = sorted === 'descending' ? ArrowDown : ArrowUp
  return (
    <th
      scope="col"
      aria-sort={sorted}
      style={{ width: column.width && `${column.width}%` }}
      className="px-1.5 text-left font-medium first:pl-4"
    >
      <button
        type="button"
        onClick={onSort}
        className={`inline-flex max-w-full items-center gap-1 rounded-md py-1.5 hover:text-ink ${column.number ? 'w-full flex-row-reverse' : ''} ${sorted === 'none' ? '' : 'font-semibold text-ink'}`}
      >
        <span className="truncate">{column.name}</span>
        <Arrow size={13} aria-hidden className={`shrink-0 ${sorted === 'none' ? 'invisible' : ''}`} />
      </button>
    </th>
  )
}

function Cell<Row>({ column, row, path }: { column: Column<Row>; row: Row; path?: string }) {
  const value = column.value(row)
  const shown = column.show ? column.show(row) : value
  const text = typeof shown === 'string' || typeof shown === 'number' ? String(shown) : undefined
  return (
    <td title={text} className={`truncate px-1.5 first:pl-4 ${column.number ? 'figures text-right text-small' : ''}`}>
      {path ? (
        <Link to={path} className="font-semibold group-hover:underline">
          {shown}
        </Link>
      ) : (
        shown
      )}
    </td>
  )
}

interface FilterChoicesProps<Row> {
  rows: Row[]
  filter: Filter<Row>
  chosen: string
  choose: (name: string) => void
}

function FilterChoices<Row>({ rows, filter, chosen, choose }: FilterChoicesProps<Row>) {
  const counts = useMemo(() => {
    const counts = new Map<string, number>([[ALL, rows.length]])
    for (const row of rows) counts.set(filter.of(row), (counts.get(filter.of(row)) ?? 0) + 1)
    return counts
  }, [rows, filter])
  return (
    <fieldset className="flex gap-1">
      <legend className="sr-only">{filter.name}</legend>
      {[ALL, ...filter.options].map((name) => (
        <label
          key={name}
          className="flex cursor-pointer items-center gap-1.5 rounded-control px-3 py-2 font-medium text-quiet hover:bg-well has-checked:bg-ink has-checked:text-panel has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input
            type="radio"
            name={filter.name}
            checked={name === chosen}
            onChange={() => choose(name)}
            className="sr-only"
          />
          {name}
          <span className="figures text-small">{counts.get(name) ?? 0}</span>
        </label>
      ))}
    </fieldset>
  )
}

interface NothingFoundProps {
  things: string
  search: string
  show: string
  clear: () => void
}

function NothingFound({ things, search, show, clear }: NothingFoundProps) {
  const among = show === ALL ? '' : ` with the status ${show}`
  return (
    <div className="px-6 py-16 text-center">
      <p className="mb-4 text-heading wrap-anywhere">
        {search ? `No ${things}${among} match "${search}".` : `There are no ${things}${among}.`}
      </p>
      <Button onClick={clear}>Show all {things}</Button>
    </div>
  )
}
