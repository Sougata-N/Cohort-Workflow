// Item 11: current vs advised order quantity per requisition, PR count and 8% a year holding cost*.
// Advised quantity = order-up-to-max rule on the requisition's own stock + on-order position, using today's max stock,
// MOQ and order multiple (plant parameters are published as of 31 Dec 2025 only*). Rule-based, not a forecast.
import type { Material, PurchaseReq } from './types'
import { orderQty } from './reorderRules'
import { HOLDING_RATE } from './insights'

export interface PrAdvice { pr: PurchaseReq; m: Material; stockPlusOnOrder: number; current: number; advised: number; reduction: number; valueReduction: number; withinTolerance: boolean }
export const TOLERANCE = 0.1 // a PR is "per advice" when its quantity is within 10% of the advised quantity*

/** Only requisitions that are not cancelled, for materials with stock and plant parameters. `pos` = stock + on order at request. */
export function adviseRequisitions(prs: PurchaseReq[], mats: Material[]): PrAdvice[] {
  const by = new Map(mats.map((m) => [m.material_id, m]))
  const out: PrAdvice[] = []
  for (const pr of prs) {
    const m = by.get(pr.material_id)
    if (!m || pr.status === 'CANCELLED' || m.max_stock_plant == null || pr.stock_plus_on_order_qty == null) continue
    const advised = orderQty(pr.stock_plus_on_order_qty, m.max_stock_plant, m.min_order_qty ?? 0, m.order_multiple ?? 1)
    const reduction = Math.max(0, pr.requested_qty - advised)
    out.push({ pr, m, stockPlusOnOrder: pr.stock_plus_on_order_qty, current: pr.requested_qty, advised, reduction, valueReduction: reduction * m.unit_cost_inr,
      withinTolerance: Math.abs(pr.requested_qty - advised) <= TOLERANCE * Math.max(advised, 1) })
  }
  return out
}

export interface SavingsSummary { fy: string; prs: number; advisedPrs: number; avoidable: number; currentValue: number; advisedValue: number; reductionValue: number; holding: number; perAdvice: number }
export function savingsByFy(rows: PrAdvice[], fy: string): SavingsSummary {
  const r = rows.filter((x) => x.pr.fiscal_year === fy)
  const sum = (fn: (x: PrAdvice) => number) => r.reduce((s, x) => s + fn(x), 0)
  return {
    fy, prs: r.length, advisedPrs: r.filter((x) => x.advised > 0).length, avoidable: r.filter((x) => x.advised === 0).length,
    currentValue: sum((x) => x.current * x.m.unit_cost_inr), advisedValue: sum((x) => x.advised * x.m.unit_cost_inr),
    reductionValue: sum((x) => x.valueReduction), holding: sum((x) => x.valueReduction) * HOLDING_RATE,
    perAdvice: r.length ? r.filter((x) => x.withinTolerance).length / r.length : 0,
  }
}
