// CSV export used by every table.
export type Cell = string | number | boolean | null | undefined
const esc = (c: Cell) => {
  const s = c == null ? '' : String(c)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (head: string[], rows: Cell[][]) => [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')

export function downloadCsv(name: string, head: string[], rows: Cell[][]) {
  const blob = new Blob(['\ufeff' + toCsv(head, rows)], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.endsWith('.csv') ? name : `${name}.csv`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
