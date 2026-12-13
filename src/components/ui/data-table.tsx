import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Columns3, Inbox } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Menu, MenuContent, MenuTrigger, MenuLabel } from './overlay'
import { DropdownMenu as DM } from 'radix-ui'
import { Pagination } from './misc'
import { Skeleton, EmptyState } from './feedback'
import { Select } from './field'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** Value used for sorting; columns without it are not sortable. */
  sortValue?: (row: T) => string | number
  className?: string
  headerClassName?: string
  /** Hidden by default; the user can switch it on in the column chooser. */
  optional?: boolean
  align?: 'left' | 'right' | 'center'
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  onRowClick?: (row: T) => void
  selectable?: boolean
  selected?: string[]
  onSelectedChange?: (ids: string[]) => void
  /** Rendered above the table when rows are selected. */
  bulkActions?: (ids: string[]) => ReactNode
  empty?: ReactNode
  pageSizes?: number[]
  initialPageSize?: number
  className?: string
  caption?: string
  toolbar?: ReactNode
}

/**
 * Admin data table (spec: patterns for every admin table): sort, column chooser,
 * 25 / 50 / 100 rows per page, bulk select, loading and empty states.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  onRowClick,
  selectable,
  selected = [],
  onSelectedChange,
  bulkActions,
  empty,
  pageSizes = [25, 50, 100],
  initialPageSize = 25,
  className,
  caption,
  toolbar,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [page, setPage] = useState(1)
  const [visible, setVisible] = useState<Record<string, boolean>>(() => Object.fromEntries(columns.map((c) => [c.key, !c.optional])))

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    if (!col?.sortValue) return rows
    const sv = col.sortValue
    return [...rows].sort((a, b) => {
      const x = sv(a)
      const y = sv(b)
      const r = x < y ? -1 : x > y ? 1 : 0
      return sort.dir === 'asc' ? r : -r
    })
  }, [rows, sort, columns])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)
  const cols = columns.filter((c) => visible[c.key] !== false)
  const pageIds = pageRows.map(rowKey)
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.includes(id))
  const toggleAll = () => {
    if (!onSelectedChange) return
    onSelectedChange(allOnPage ? selected.filter((id) => !pageIds.includes(id)) : Array.from(new Set([...selected, ...pageIds])))
  }
  const toggle = (id: string) => onSelectedChange?.(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  return (
    <div className={cn('overflow-hidden rounded-card border border-line bg-card shadow-card', className)}>
      {(toolbar || columns.some((c) => c.optional)) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
          <Menu>
            <MenuTrigger className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line-strong px-3 text-sm font-semibold text-ink-2 hover:bg-gray-50">
              <Columns3 className="size-4" aria-hidden /> Columns
            </MenuTrigger>
            <MenuContent>
              <MenuLabel>Show columns</MenuLabel>
              {columns.map((c) => (
                <DM.CheckboxItem
                  key={c.key}
                  checked={visible[c.key] !== false}
                  onCheckedChange={(v) => setVisible((s) => ({ ...s, [c.key]: !!v }))}
                  onSelect={(e) => e.preventDefault()}
                  className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm text-ink outline-none data-[highlighted]:bg-gray-100"
                >
                  <span className={cn('flex size-4 items-center justify-center rounded border', visible[c.key] !== false ? 'border-primary-600 bg-primary-600 text-white' : 'border-line-strong')}>
                    {visible[c.key] !== false && <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth={2}><path d="M2.5 6.5 5 9l4.5-6" /></svg>}
                  </span>
                  {typeof c.header === 'string' ? c.header : c.key}
                </DM.CheckboxItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
      )}

      {selectable && selected.length > 0 && bulkActions && (
        <div className="flex flex-wrap items-center gap-3 border-b border-primary-100 bg-primary-50 px-4 py-2.5">
          <span className="text-sm font-semibold text-primary-800">{selected.length} selected</span>
          <div className="flex flex-wrap gap-2">{bulkActions(selected)}</div>
          <button className="ml-auto text-sm font-semibold text-primary-700 hover:underline" onClick={() => onSelectedChange?.([])}>
            Clear
          </button>
        </div>
      )}

      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line bg-gray-50/70 text-left">
              {selectable && (
                <th className="w-12 px-4 py-3">
                  <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={toggleAll} className="size-4 accent-primary-600" />
                </th>
              )}
              {cols.map((c) => {
                const active = sort?.key === c.key
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('whitespace-nowrap px-4 py-3 text-caption font-semibold uppercase tracking-wide text-ink-3', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.headerClassName)}
                  >
                    {c.sortValue ? (
                      <button
                        className={cn('inline-flex items-center gap-1 uppercase hover:text-ink', active && 'text-ink')}
                        onClick={() => setSort(active ? (sort!.dir === 'asc' ? { key: c.key, dir: 'desc' } : null) : { key: c.key, dir: 'asc' })}
                      >
                        {c.header}
                        {active ? sort!.dir === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ChevronsUpDown className="size-3.5 opacity-50" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {selectable && <td className="px-4 py-4"><Skeleton className="size-4" /></td>}
                  {cols.map((c) => (
                    <td key={c.key} className="px-4 py-4">
                      <Skeleton className="h-4 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading &&
              pageRows.map((row) => {
                const id = rowKey(row)
                const isSel = selected.includes(id)
                return (
                  <tr
                    key={id}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn('border-b border-line transition-colors last:border-0', onRowClick && 'cursor-pointer hover:bg-gray-50', isSel && 'bg-primary-50/60 hover:bg-primary-50')}
                  >
                    {selectable && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label="Select row" checked={isSel} onChange={() => toggle(id)} className="size-4 accent-primary-600" />
                      </td>
                    )}
                    {cols.map((c) => (
                      <td key={c.key} className={cn('px-4 py-3 align-middle text-ink', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
          </tbody>
        </table>
        {!loading && rows.length === 0 && (empty ?? <EmptyState compact icon={<Inbox />} title="Nothing here" body="No rows match these filters. Try clearing a filter." />)}
      </div>

      {!loading && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-3">
          <div className="flex items-center gap-2">
            <span>Rows per page</span>
            <Select
              size="sm"
              className="w-20"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              aria-label="Rows per page"
            >
              {pageSizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <span className="tabular">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of {sorted.length}
            </span>
          </div>
          <Pagination page={safePage} pageCount={pageCount} onPage={setPage} />
        </div>
      )}
    </div>
  )
}
