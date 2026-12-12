// Number formats. INR in Indian lakh / crore; the full value goes in the tooltip (see fullInr).
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const nf2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

export const fullInr = (v: number | null | undefined) => (v == null ? '-' : `INR ${nf2.format(v)}`)

export function inr(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '-'
  const a = Math.abs(v), s = v < 0 ? '-' : ''
  if (a >= 1e7) return `${s}INR ${nf2.format(a / 1e7)} Cr`
  if (a >= 1e5) return `${s}INR ${nf2.format(a / 1e5)} L`
  return `${s}INR ${nf0.format(a)}`
}
export const num = (v: number | null | undefined, d = 0) =>
  v == null || Number.isNaN(v) ? '-' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: d }).format(v)
export const qty = (v: number | null | undefined, uom: string) => (v == null ? '-' : `${num(v, 0)} ${uom}`)
export const pct = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? '-' : `${(v * 100).toFixed(d)}%`)
export const pct100 = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? '-' : `${v.toFixed(d)}%`)
export const days = (v: number | null | undefined) => (v == null ? '-' : `${num(v, 1)} d`)
export const label = (s: string | null | undefined) =>
  s == null ? '-' : s.replace(/_/g, ' ').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
