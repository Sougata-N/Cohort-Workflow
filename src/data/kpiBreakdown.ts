// KPI 1-4 split by warehouse, material type, material group and criticality.
// Baseline = lowest month-end value of the prior fiscal year for that member; target = baseline x (1 - cut); actual = latest month-end.
import type { Material, ObsoleteRow } from './types'
import type { MonthVal } from './idleHistory'
import { fiscalYear } from './series'
import { priorFy } from './kpis'

export type Dim = 'storage_location_id' | 'material_type' | 'material_group' | 'criticality'
export const DIMS: { key: Dim; label: string }[] = [
  { key: 'storage_location_id', label: 'Warehouse' }, { key: 'material_type', label: 'Material type' },
  { key: 'material_group', label: 'Material group' }, { key: 'criticality', label: 'Criticality' },
]
export const KPI_DEFS = [
  { n: 1, name: 'Gross inventory', field: 'gross' as const, cut: 0.1 }, { n: 2, name: 'Non-moving (NMI)', field: 'nm' as const, cut: 0.1 },
  { n: 3, name: 'Slow-moving (SMI)', field: 'sm' as const, cut: 0.2 },
]
export interface BreakRow { member: string; n: number; kpi: string; baseline: number; target: number; actual: number; change: number; delta: number; met: boolean; month: string }

/** Sum the member's materials per month, then take baseline and actual from that monthly total. */
export function memberSeries(mats: Material[], monthly: Map<string, MonthVal[]>, dim: Dim, member: string) {
  const acc = new Map<string, MonthVal>()
  for (const m of mats) {
    if (m[dim] !== member) continue
    for (const r of monthly.get(m.material_id) ?? []) {
      const a = acc.get(r.month) ?? { month: r.month, gross: 0, sm: 0, nm: 0, obsolete: 0 }
      a.gross += r.gross; a.sm += r.sm; a.nm += r.nm; a.obsolete += r.obsolete; acc.set(r.month, a)
    }
  }
  return [...acc.values()].sort((a, b) => a.month.localeCompare(b.month))
}

export function breakdown(mats: Material[], monthly: Map<string, MonthVal[]>, dim: Dim): BreakRow[] {
  const members = [...new Set(mats.map((m) => String(m[dim])))].sort()
  const out: BreakRow[] = []
  for (const member of members) {
    const s = memberSeries(mats, monthly, dim, member), last = s.at(-1)
    if (!last) continue
    const pf = priorFy(fiscalYear(last.month)), prior = s.filter((r) => fiscalYear(r.month) === pf)
    if (!prior.length) continue
    for (const k of KPI_DEFS) {
      const baseline = Math.min(...prior.map((r) => r[k.field])), actual = last[k.field], target = baseline * (1 - k.cut)
      out.push({ member, n: k.n, kpi: k.name, baseline, target, actual, change: baseline ? actual / baseline - 1 : 0, delta: actual - baseline, met: actual <= target, month: last.month })
    }
  }
  return out
}

/** KPI 4: newly obsolete value by fiscal year of the obsolete-since date, for the materials of each member. */
export function obsoleteConversion(mats: Material[], obs: ObsoleteRow[], dim: Dim) {
  const by = new Map(mats.map((m) => [m.material_id, String(m[dim])]))
  const out = new Map<string, Map<string, number>>()
  for (const o of obs) {
    const mem = by.get(o.material_id)
    if (!mem) continue
    const f = out.get(mem) ?? new Map<string, number>()
    f.set(o.fy_obsolete_since, (f.get(o.fy_obsolete_since) ?? 0) + o.inventory_value_inr); out.set(mem, f)
  }
  return out
}
