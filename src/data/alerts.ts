// Alerts and notification content, built from rule results and predictions. Never sent anywhere.
import type { Material, Requirement, OpenPo } from './types'
import { isOverstock } from './inventory'
import { inr } from './format'

export type Severity = 'critical' | 'high' | 'medium' | 'info'
export interface Alert { id: string; kind: string; severity: Severity; source: 'Rule' | 'Prediction'; material_id: string; title: string; detail: string; owner: string; action: string; recipients: string[] }

const A = (a: Omit<Alert, 'id'>, i: number): Alert => ({ ...a, id: `${a.kind}-${a.material_id}-${i}` })

export function buildAlerts(mats: Material[], reqs: Requirement[], pos: OpenPo[]): Alert[] {
  const out: Omit<Alert, 'id'>[] = []
  for (const m of mats) {
    const tag = `${m.material_id} ${m.material_description}`
    if (m.status_rule === 'CRITICAL_SHORTAGE') out.push({ kind: 'Critical shortage', severity: 'critical', source: 'Rule', material_id: m.material_id, title: `Critical shortage: ${tag}`, detail: m.status_reason ?? '', owner: 'Stores planner', action: 'Raise or expedite a requisition now', recipients: ['Stores planner', 'Procurement lead', 'Plant manager'] })
    else if (m.status_rule === 'UNDERSTOCK') out.push({ kind: 'Understock', severity: 'high', source: 'Rule', material_id: m.material_id, title: `Understock: ${tag}`, detail: m.status_reason ?? '', owner: 'Stores planner', action: 'Review the reorder suggestion', recipients: ['Stores planner', 'Procurement lead'] })
    if (isOverstock(m)) out.push({ kind: 'Overstock', severity: 'medium', source: 'Rule', material_id: m.material_id, title: `Overstock: ${tag}`, detail: `Available ${m.available_qty} ${m.uom} above 1.5 x max ${m.max_stock_plant}; excess ${inr(m.excess_value_inr)}.`, owner: 'Procurement lead', action: 'Hold orders; review open POs', recipients: ['Procurement lead', 'Stores planner'] })
    if (m.idle_band_rule === 'SM' || m.idle_band_rule === 'NM') out.push({ kind: m.idle_band_rule === 'SM' ? 'Slow moving' : 'Non moving', severity: 'medium', source: 'Rule', material_id: m.material_id, title: `${m.idle_band_rule === 'SM' ? 'Slow moving' : 'Non moving'}: ${tag}`, detail: `${m.idle_days} days since last issue; value ${inr(m.inventory_value_inr)}.`, owner: 'Stores planner', action: 'Review use, redeploy or plan disposal', recipients: ['Stores planner', 'Maintenance planner'] })
    if (m.idle_band_rule === 'OBSOLETE') out.push({ kind: 'Obsolete', severity: 'info', source: 'Rule', material_id: m.material_id, title: `Obsolete: ${tag}`, detail: `${m.idle_days} days since last issue; value ${inr(m.inventory_value_inr)}.`, owner: 'Plant manager', action: 'Decide on disposal or write-off', recipients: ['Plant manager', 'Stores planner'] })
  }
  const ids = new Set(mats.map((m) => m.material_id))
  for (const r of reqs.filter((x) => ids.has(x.material_id) && x.horizon_label.startsWith('31 Mar'))) {
    if (r.pr_timing?.startsWith('Raise')) out.push({ kind: 'PR timing', severity: 'high', source: 'Prediction', material_id: r.material_id, title: `PR date passed: ${r.material_id}`, detail: `Projected PR date ${r.pr_date} is before the as-of date; net requirement ${inr(r.net_requirement_inr)} to 31 Mar 2026.`, owner: 'Procurement lead', action: 'Raise now', recipients: ['Procurement lead', 'Stores planner'] })
    if (r.net_requirement_qty > 0 && r.demand_basis === 'forecast') out.push({ kind: 'Forecast shortage', severity: 'medium', source: 'Prediction', material_id: r.material_id, title: `Forecast shortfall to 31 Mar: ${r.material_id}`, detail: `Net requirement ${r.net_requirement_qty.toFixed(0)} ${r.uom}.`, owner: 'Stores planner', action: 'Plan requisition', recipients: ['Stores planner'] })
  }
  for (const p of pos.filter((x) => ids.has(x.material_id) && x.overdue_at_asof)) out.push({ kind: 'Overdue PO', severity: 'high', source: 'Rule', material_id: p.material_id, title: `Overdue PO ${p.po_number}: ${p.material_id}`, detail: `Promised ${p.promised_delivery_date}; open ${p.open_qty} ${p.uom}.`, owner: 'Procurement lead', action: 'Chase the supplier', recipients: ['Procurement lead'] })
  const rank: Record<Severity, number> = { critical: 0, high: 1, medium: 2, info: 3 }
  return out.map((a, i) => A(a, i)).sort((a, b) => rank[a.severity] - rank[b.severity])
}
