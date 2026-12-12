// Rule-based selectors computed in the browser from the published files (no T3 output file exists in public/data).
import type { Material, OpenPo, ForecastDay, Requirement } from './types'
import { sumBy, isOverstock } from './inventory'

export const monthEnd = (ym: string) => {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7))
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

/** Item 1. Projected month-end stock = stock + open PO due by that date - cumulative adjusted forecast, floored at 0. Prediction. */
export function projectedMonthEnd(mats: Material[], pos: OpenPo[], fc: ForecastDay[], months: string[]) {
  const cum = new Map<string, number[]>()
  const byMat = new Map<string, ForecastDay[]>()
  for (const d of fc) (byMat.get(d.material_id) ?? byMat.set(d.material_id, []).get(d.material_id)!).push(d)
  for (const [id, days] of byMat) cum.set(id, months.map((m) => { const end = monthEnd(m); return sumBy(days.filter((d) => d.ds <= end), (d) => d.adjusted_qty) }))
  return mats.map((m) => {
    const f = cum.get(m.material_id) ?? months.map(() => 0)
    const proj = months.map((mo, i) => {
      const due = sumBy(pos.filter((p) => p.material_id === m.material_id && p.promised_delivery_date <= monthEnd(mo)), (p) => p.open_qty)
      return Math.max(0, m.available_qty + due - f[i])
    })
    return { m, proj, moving: byMat.has(m.material_id) }
  })
}

/** Item 8. MRP eligible when used (net consumption > 0) in at least 9 of the last 12 months and the item is Active, else Manual. */
export function mrpEligibility(monthly: Map<string, Map<string, number>>, mats: Material[], lastMonths: string[], prevMonths: string[]) {
  return mats.map((m) => {
    const row = monthly.get(m.material_id)
    const used = lastMonths.filter((mo) => (row?.get(mo) ?? 0) > 0).length
    const last = sumBy(lastMonths, (mo) => row?.get(mo) ?? 0), prev = sumBy(prevMonths, (mo) => row?.get(mo) ?? 0)
    const trend = prev === 0 ? (last > 0 ? 'new use' : 'flat') : last > prev * 1.1 ? 'rising' : last < prev * 0.9 ? 'falling' : 'flat'
    return { m, used, eligible: used >= 9 && m.idle_band_rule === 'ACTIVE', last, prev, trend }
  })
}

/** Item 12. Opportunity counts each material once: SM/NM/obsolete materials at full value, Active materials at their excess value. */
export function opportunity(mats: Material[]) {
  let idle = 0, excess = 0
  for (const m of mats) {
    if (m.idle_band_rule !== 'ACTIVE') idle += m.inventory_value_inr
    else if (isOverstock(m)) excess += m.excess_value_inr
  }
  const total = sumBy(mats, (m) => m.inventory_value_inr)
  return { idle, excess, value: idle + excess, total, pct: total ? (idle + excess) / total : 0 }
}
export const HOLDING_RATE = 0.08 // 8% a year*

/** Item 10. Possible duplicates inside a group: token-set similarity that ignores case and word order and tolerates typos. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
const tokSim = (a: string, b: string) => (a === b ? 1 : /^\d/.test(a) || /^\d/.test(b) ? 0 : 1 - lev(a, b) / Math.max(a.length, b.length))
export function similarity(a: string, b: string): number {
  const ta = norm(a), tb = norm(b)
  if (!ta.length || !tb.length) return 0
  const used = new Set<number>(); let sum = 0
  for (const x of ta) {
    let best = 0, bi = -1
    tb.forEach((y, i) => { if (used.has(i)) return; const s = tokSim(x, y); if (s > best) { best = s; bi = i } })
    if (bi >= 0 && best >= 0.75) { used.add(bi); sum += best }
  }
  return sum / Math.max(ta.length, tb.length)
}
export function duplicates(mats: Material[], threshold = 0.8) {
  const out: { a: Material; b: Material; score: number; flag: string }[] = []
  const byGrp = new Map<string, Material[]>()
  for (const m of mats) (byGrp.get(m.material_group) ?? byGrp.set(m.material_group, []).get(m.material_group)!).push(m)
  for (const list of byGrp.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const s = similarity(list[i].material_description, list[j].material_description)
    if (s >= threshold) out.push({ a: list[i], b: list[j], score: Math.round(s * 100) / 100, flag: 'Needs review' })
  }
  return out.sort((x, y) => y.score - x.score)
}

/** Item 9. Suggested ROP = daily demand x mean lead time + suggested safety stock; flag a difference above 10% from the current ROP. */
export function suggestedRop(mats: Material[], reqs: Requirement[], threshold = 0.1) {
  const rq = new Map(reqs.filter((r) => r.horizon_label.startsWith('31 Dec')).map((r) => [r.material_id, r]))
  const out: { m: Material; ss: number; rop: number; curRop: number; curSs: number; diff: number; flag: boolean }[] = []
  for (const m of mats) {
    const r = rq.get(m.material_id)
    if (!r || r.lead_mean_days == null || m.avg_daily_demand_2025_plant == null || m.reorder_point_plant == null || m.safety_stock_plant == null) continue
    const ss = r.safety_stock_qty, rop = m.avg_daily_demand_2025_plant * r.lead_mean_days + ss
    const diff = m.reorder_point_plant ? (rop - m.reorder_point_plant) / m.reorder_point_plant : 0
    out.push({ m, ss, rop, curRop: m.reorder_point_plant, curSs: m.safety_stock_plant, diff, flag: Math.abs(diff) > threshold })
  }
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}
