// Item 5: PR suggestions for Active, non-overstock materials. Rule-based; the source recommendation is shown next to it.
import type { Material, Pipeline, Reorder } from './types'
import { isOverstock } from './inventory'

export interface PrSuggestion {
  m: Material; position: number; rop: number; demand: number; prDate: string; raiseNow: boolean; daysOverdue: number
  qty: number; value: number; prType: string; shutdown: string | null; source?: Reorder; covered: boolean
}
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)

/** Order quantity: up to max stock, at least MOQ, rounded up to the order multiple. 0 when the position is at or above max. */
export function orderQty(position: number, max: number, moq: number, mult: number): number {
  const need = max - position
  if (need <= 0) return 0
  const q = Math.max(need, moq || 0), m = mult || 1
  return Math.ceil(q / m - 1e-12) * m
}

export function prSuggestions(mats: Material[], pipe: Pipeline[], src: Reorder[], asOf: string): PrSuggestion[] {
  const po = new Map(pipe.map((p) => [p.material_id, p.open_po_qty]))
  const so = new Map(src.map((r) => [r.material_id, r]))
  const out: PrSuggestion[] = []
  for (const m of mats) {
    if (m.idle_band_rule !== 'ACTIVE' || isOverstock(m)) continue
    if (m.reorder_point_plant == null || m.max_stock_plant == null || !m.avg_daily_demand_2025_plant) continue
    const position = m.available_qty + (po.get(m.material_id) ?? 0)
    const d = m.avg_daily_demand_2025_plant
    const raiseNow = position <= m.reorder_point_plant
    const daysTo = raiseNow ? 0 : Math.floor((position - m.reorder_point_plant) / d)
    const daysOverdue = raiseNow ? Math.ceil((m.reorder_point_plant - position) / d) : 0
    const qty = orderQty(position, m.max_stock_plant, m.min_order_qty ?? 0, m.order_multiple ?? 1)
    const s = so.get(m.material_id)
    out.push({
      m, position, rop: m.reorder_point_plant, demand: d, prDate: addDays(asOf, daysTo), raiseNow, daysOverdue, qty, value: qty * m.unit_cost_inr,
      prType: m.shutdown_material_flag === 'Y' ? 'ZSPR' : 'ZSTD', shutdown: s?.shutdown_id ?? null, source: s, covered: (po.get(m.material_id) ?? 0) > 0 && m.available_qty <= m.reorder_point_plant && position > m.reorder_point_plant,
    })
  }
  return out.sort((a, b) => Number(b.raiseNow) - Number(a.raiseNow) || a.prDate.localeCompare(b.prDate))
}
