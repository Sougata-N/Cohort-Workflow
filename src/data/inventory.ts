// Selectors for stock position. Values in INR may be added; quantities are kept per unit of measure.
import type { Material, Pipeline, Reorder, RopChange, ObsoleteRow, OpenPo } from './types'

export const sumBy = <T,>(rows: T[], fn: (r: T) => number | null | undefined) => rows.reduce((s, r) => s + (fn(r) ?? 0), 0)

export function qtyByUom<T extends { uom: string }>(rows: T[], fn: (r: T) => number | null | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) out[r.uom] = (out[r.uom] ?? 0) + (fn(r) ?? 0)
  return out
}

export const BANDS = ['ACTIVE', 'SM', 'NM', 'OBSOLETE'] as const
export const BAND_NAME: Record<string, string> = { ACTIVE: 'Active', SM: 'Slow moving', NM: 'Non moving', OBSOLETE: 'Obsolete' }
export const STATUSES = ['NORMAL', 'UNDERSTOCK', 'CRITICAL_SHORTAGE', 'OVERSTOCK'] as const

export function bandSummary(mats: Material[]) {
  return BANDS.map((b) => {
    const rows = mats.filter((m) => m.idle_band_rule === b)
    return { band: b, count: rows.length, value: sumBy(rows, (m) => m.inventory_value_inr) }
  })
}
export function statusSummary(mats: Material[]) {
  return STATUSES.map((s) => {
    const rows = mats.filter((m) => m.status_rule === s)
    return { status: s, count: rows.length, value: sumBy(rows, (m) => m.inventory_value_inr) }
  })
}

export const isOverstock = (m: Material) => m.max_stock_plant != null && m.available_qty > 1.5 * m.max_stock_plant

/** Excess value counts overstock materials only (available above max, and only when > 1.5 x max). */
export const excessValue = (mats: Material[]) => sumBy(mats.filter(isOverstock), (m) => m.excess_value_inr)

export interface RopRow {
  m: Material; position: number; openPo: number; rop: number; covered: boolean; shortfall: number
}
/** Below-ROP materials. `covered` = stock plus open PO quantity reaches the reorder point (pipeline-covered). */
export function belowRop(mats: Material[], pipe: Pipeline[]): RopRow[] {
  const po = new Map(pipe.map((p) => [p.material_id, p.open_po_qty]))
  const out: RopRow[] = []
  for (const m of mats) {
    if (m.reorder_point_plant == null) continue
    if (m.available_qty > m.reorder_point_plant) continue
    const openPo = po.get(m.material_id) ?? 0
    const position = m.available_qty + openPo
    out.push({ m, position, openPo, rop: m.reorder_point_plant, covered: position >= m.reorder_point_plant, shortfall: Math.max(0, m.reorder_point_plant - position) })
  }
  return out.sort((a, b) => Number(a.covered) - Number(b.covered) || b.m.inventory_value_inr - a.m.inventory_value_inr)
}

export function obsoleteByFy(rows: ObsoleteRow[], ids: Set<string>) {
  const by = new Map<string, { fy: string; count: number; value: number }>()
  for (const r of rows) {
    if (!ids.has(r.material_id)) continue
    const e = by.get(r.fy_obsolete_since) ?? { fy: r.fy_obsolete_since, count: 0, value: 0 }
    e.count++; e.value += r.inventory_value_inr
    by.set(r.fy_obsolete_since, e)
  }
  return [...by.values()].sort((a, b) => a.fy.localeCompare(b.fy))
}

/** ROP changes above the threshold (default 10%), as flagged for review. */
export const ropFlags = (rows: RopChange[], ids: Set<string>, threshold = 10) =>
  rows.filter((r) => ids.has(r.material_id) && Math.abs(r.change_pct) > threshold).sort((a, b) => b.change_date.localeCompare(a.change_date))

export const overdueOpenPos = (rows: OpenPo[], ids: Set<string>, prt = '') =>
  rows.filter((r) => ids.has(r.material_id) && r.overdue_at_asof && (!prt || r.pr_type === prt))

/** Source reorder recommendations that are at or past the PR date at the as-of date. */
export const raiseNow = (rows: Reorder[], ids: Set<string>, asOf: string) =>
  rows.filter((r) => ids.has(r.material_id) && r.recommended_pr_date <= asOf).map((r) => ({
    ...r, daysOverdue: Math.round((Date.parse(asOf) - Date.parse(r.recommended_pr_date)) / 86400000),
  }))

export function dohOver180(mats: Material[]) {
  return mats.filter((m) => m.days_on_hand != null && m.days_on_hand > 180)
}
