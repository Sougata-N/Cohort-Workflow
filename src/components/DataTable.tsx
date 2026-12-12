import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Download } from 'lucide-react'
import { downloadCsv, type Cell } from '../data/csv'
import { EmptyState } from './ui'

export interface Col<T> {
  key: string; header: string; num?: boolean
  value: (r: T) => Cell                 // raw value (sort and CSV)
  render?: (r: T) => ReactNode          // display
}
interface Props<T> { name: string; cols: Col<T>[]; rows: T[]; rowKey: (r: T, i: number) => string; empty?: string; limit?: number; hideExport?: boolean; maxHeight?: string }

/** Sticky-header table with sorting and a CSV export of exactly the rows shown (all rows, not only the visible page). */
export function DataTable<T>({ name, cols, rows, rowKey, empty = 'No rows for the current filters', limit = 200, hideExport, maxHeight }: Props<T>) {
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null)
  const [all, setAll] = useState(false)
  const sorted = useMemo(() => {
    if (!sort) return rows
    const c = cols.find((x) => x.key === sort.k)!
    return [...rows].sort((a, b) => {
      const x = c.value(a), y = c.value(b)
      if (x == null) return 1
      if (y == null) return -1
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [rows, sort, cols])
  const shown = all ? sorted : sorted.slice(0, limit)
  return (
    <div className="grid gap-2">
      <div className="tbl-wrap" style={maxHeight ? { maxHeight } : undefined} tabIndex={0} aria-label={`${name} table`}>
        <table className="tbl">
          <thead><tr>{cols.map((c) => (
            <th key={c.key} className={c.num ? 'num' : ''} aria-sort={sort?.k === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
              <button className="inline-flex items-center gap-1 font-semibold bg-transparent border-0 cursor-pointer text-muted" onClick={() => setSort(sort?.k === c.key ? { k: c.key, dir: (sort.dir * -1) as 1 | -1 } : { k: c.key, dir: 1 })}>
                {c.header}{sort?.k === c.key && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
              </button></th>))}</tr></thead>
          <tbody>{shown.map((r, i) => <tr key={rowKey(r, i)}>{cols.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : (c.value(r) ?? '-')}</td>)}</tr>)}</tbody>
        </table>
        {rows.length === 0 && <EmptyState title={empty} hint="Clear a filter to widen the selection." />}
      </div>
      <div className="flex items-center justify-between gap-2 flex-wrap no-print">
        <span className="caption">{rows.length} row{rows.length === 1 ? '' : 's'}{!all && rows.length > limit ? `, first ${limit} shown` : ''}</span>
        <div className="flex gap-2">
          {rows.length > limit && <button className="btn btn-sm btn-ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all'}</button>}
          {!hideExport && <button className="btn btn-sm" disabled={!rows.length} onClick={() => downloadCsv(name, cols.map((c) => c.header), sorted.map((r) => cols.map((c) => c.value(r))))}><Download size={14} aria-hidden />CSV</button>}
        </div>
      </div>
    </div>
  )
}
