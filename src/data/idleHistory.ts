// Month-end idle band per material, rebuilt from daily issues (movement 261) and the month-end stock snapshots.
// Rule: idle days = month-end minus last issue on or before it (material creation date if never issued).
// Active 0-90, SM 91-180, NM 181-365, Obsolete > 365 (as briefed*). Reproduces the published KPI series exactly.
import type { Material, StockMonth } from './types'

export interface IssueDay { date: string; material_id: string; issue_261: number }
const DAY = 86400000
export const dayNo = (iso: string) => Math.floor(Date.parse(iso) / DAY)
export const bandOf = (idle: number) => (idle <= 90 ? 'ACTIVE' : idle <= 180 ? 'SM' : idle <= 365 ? 'NM' : 'OBSOLETE')

/** Sorted day numbers on which each material was issued. */
export function issueIndex(rows: IssueDay[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const r of rows) if (r.issue_261 > 0) { const l = m.get(r.material_id); l ? l.push(dayNo(r.date)) : m.set(r.material_id, [dayNo(r.date)]) }
  for (const l of m.values()) l.sort((a, b) => a - b)
  return m
}
/** Number of entries <= x (upper bound) in a sorted list. */
export function upper(l: number[], x: number) { let lo = 0, hi = l.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (l[mid] <= x) lo = mid + 1; else hi = mid } return lo }

export function idleDaysAt(idx: Map<string, number[]>, id: string, created: string | null, at: number): number {
  const l = idx.get(id) ?? [], i = upper(l, at)
  const last = i ? l[i - 1] : created ? dayNo(created) : at
  return at - last
}
export const monthEndIso = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10)

export interface MonthVal { month: string; gross: number; sm: number; nm: number; obsolete: number }
/** Month-end value per material (gross, SM, NM, obsolete) for the in-totals materials. */
export function monthlyByMaterial(stock: StockMonth[], mats: Material[], idx: Map<string, number[]>, created: Map<string, string | null>) {
  const byId = new Map(mats.map((m) => [m.material_id, m]))
  const out = new Map<string, MonthVal[]>()
  for (const s of stock) {
    const m = byId.get(s.material_id)
    if (!m) continue
    const v = s.closing_qty * m.unit_cost_inr, idle = idleDaysAt(idx, s.material_id, created.get(s.material_id) ?? null, dayNo(s.snapshot_date)), b = bandOf(idle)
    const row: MonthVal = { month: s.snapshot_date.slice(0, 7), gross: v, sm: b === 'SM' ? v : 0, nm: b === 'NM' ? v : 0, obsolete: b === 'OBSOLETE' ? v : 0 }
    const l = out.get(s.material_id); l ? l.push(row) : out.set(s.material_id, [row])
  }
  return out
}
