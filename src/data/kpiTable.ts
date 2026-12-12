// The 13 KPIs: baseline, target, actual, status, period. Computed from published files only. Items not computable are "Not built".
import type { Kpi, Material, ObsoleteRow, PurchaseReq, RopChange, Requirement, MetricRow, Initiative } from './types'
import { reduceKpi, nomDaysCut, priorFy } from './kpis'
import { kpiSeries } from './series'

export interface KpiRow {
  n: number; name: string; target: string; baseline: string; actual: string; status: 'On target' | 'Off target' | 'Not built' | 'Info'; period: string
  filters: string; note: string; assumed: boolean; unit: string
}
interface In { kpis: Kpi[]; mats: Material[]; obs: ObsoleteRow[]; prs: PurchaseReq[]; rop: RopChange[]; reqs: Requirement[]; metrics: MetricRow[]; ini: Initiative[] }
const f = (v: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v)
const cr = (v: number) => `INR ${f(v / 1e7)} Cr`
const st = (ok: boolean): KpiRow['status'] => (ok ? 'On target' : 'Off target')
const NB = 'Not built: needs the T3 scoring output, which is not in public/data/'

export function kpiTable(i: In): KpiRow[] {
  const rows: KpiRow[] = []
  const red = (n: number, name: string, code: string, cut: number, filters: string, note: string) => {
    const c = reduceKpi(i.kpis, code, cut)
    rows.push(c ? { n, name, target: `${cr(c.target)} (-${cut * 100}% vs baseline)`, baseline: `${cr(c.baseline)} (lowest ${c.baseFy} month-end)`, actual: `${cr(c.actual)} (${(c.change * 100).toFixed(1)}% vs baseline)`, status: st(c.met), period: `${c.asOfMonth} month-end`, filters, note, assumed: false, unit: 'INR Cr' }
      : { n, name, target: '-', baseline: '-', actual: '-', status: 'Not built', period: '-', filters, note: 'Series missing', assumed: false, unit: 'INR Cr' })
  }
  const iniNet = i.ini.filter((x) => x.effective_date >= '2025-10-01' && x.effective_date <= '2025-12-31').reduce((a, x) => a + (x.effect === 'DECREASE' ? -1 : 1) * x.inventory_value_impact_inr, 0)
  red(1, 'Gross inventory value', 'GROSS_INVENTORY_VALUE_INR', 0.1, 'Source series: all stocked materials only; warehouse, type, group, criticality filters not available monthly*', 'Quarter and year view. Initiatives dated in the quarter are netted out in the Actual column.')
  const r1 = rows[0]; if (r1.status !== 'Not built') r1.actual += `; net of listed initiatives (Oct-Dec 2025): ${cr(Number(reduceKpi(i.kpis, 'GROSS_INVENTORY_VALUE_INR', 0.1)!.actual) - iniNet)}`
  red(2, 'Non-moving inventory (NMI)', 'NON_MOVING_VALUE_INR', 0.1, 'As KPI 1', 'Monthly target.')
  red(3, 'Slow-moving inventory (SMI)', 'SLOW_MOVING_VALUE_INR', 0.2, 'As KPI 1', 'Monthly target.')
  // 4 obsolete conversion by FY
  const by = (fy: string) => i.obs.filter((o) => o.fy_obsolete_since === fy).reduce((s, o) => s + o.inventory_value_inr, 0)
  const cur = 'FY2025-26', prev = priorFy(cur), pv = by(prev), cv = by(cur)
  rows.push({ n: 4, name: 'Obsolete conversion (newly obsolete value)*', target: `${cr(pv * 0.95)} (-5% vs ${prev})`, baseline: `${cr(pv)} (${prev})`, actual: `${cr(cv)} (${cur} to date)`, status: st(cv <= pv * 0.95), period: `${cur} to 31 Dec 2025`, filters: 'Material scope only', note: 'Value is today\'s stock value of materials by obsolete-since fiscal year.', assumed: true, unit: 'INR Cr' })
  const w = i.metrics.find((m) => m.level === 'all' && m.method === 'model')
  rows.push({ n: 5, name: 'Demand forecast accuracy (1 - WAPE)', target: '100%', baseline: 'N/A', actual: w ? `${((1 - w.daily_wape) * 100).toFixed(1)}% daily (backtest 2025)` : '-', status: 'Off target', period: '2025 backtest', filters: 'Fixed: backtest on all 76 moving series', note: 'Backtest, not a live measurement. 100% is the briefed target.', assumed: false, unit: '%' })
  rows.push({ n: 6, name: 'Inventory forecast accuracy (1 - WAPE) > 90%*', target: '> 90%*', baseline: 'N/A', actual: 'Not built', status: 'Not built', period: '-', filters: '-', note: 'No stock-level forecast backtest was published; only demand is backtested.', assumed: true, unit: '%' })
  rows.push({ n: 7, name: 'SM / NM prediction recall and precision*', target: '100%*', baseline: 'N/A', actual: 'Not built', status: 'Not built', period: '-', filters: '-', note: NB, assumed: true, unit: '%' })
  const crit = i.mats.filter((m) => m.in_totals && (m.criticality === 'VITAL' || m.insurance_spare_flag === 'Y') && m.safety_stock_plant != null)
  const ok = crit.filter((m) => m.available_qty >= (m.safety_stock_plant ?? 0)).length
  rows.push({ n: 8, name: 'Vital + insurance stock at or above safety stock*', target: '> 95%*', baseline: 'N/A', actual: `${crit.length ? ((ok / crit.length) * 100).toFixed(1) : '-'}% (${ok} of ${crit.length} materials)`, status: st(crit.length > 0 && ok / crit.length > 0.95), period: '31 Dec 2025', filters: 'Warehouse, group, type', note: 'Rule result at the as-of date.', assumed: true, unit: '%' })
  const mats = i.mats.filter((m) => m.in_totals), reviewed = new Set(i.rop.filter((r) => r.change_date >= '2025-01-01').map((r) => r.material_id))
  const rv = mats.filter((m) => reviewed.has(m.material_id)).length
  rows.push({ n: 9, name: 'ROP reviewed in the last 12 months*', target: '100%*', baseline: 'N/A', actual: `${((rv / mats.length) * 100).toFixed(1)}% (${rv} of ${mats.length})`, status: st(rv === mats.length), period: '2025', filters: 'Material scope', note: 'Reviewed = at least one ROP change record in 2025.', assumed: true, unit: '%' })
  rows.push({ n: 10, name: 'Duplicates found (H/Y)', target: '100%', baseline: 'N/A', actual: 'Not scored', status: 'Not built', period: '-', filters: '-', note: 'Candidates are listed on the Data quality screen; scoring against labels needs the T3 output.', assumed: false, unit: '%' })
  const mov = i.reqs.filter((r) => r.horizon_label.startsWith('31 Dec') && r.demand_basis === 'forecast'), cov = mov.filter((r) => r.pr_date).length
  rows.push({ n: 11, name: 'PR date coverage*', target: '100%*', baseline: 'N/A', actual: `${mov.length ? ((cov / mov.length) * 100).toFixed(1) : '-'}% (${cov} of ${mov.length} moving items)`, status: st(mov.length > 0 && cov === mov.length), period: '2026 projection', filters: 'Material scope', note: 'Moving items with a projected PR date.', assumed: true, unit: '%' })
  const half = (h: string) => i.prs.filter((p) => p.fy_half === h && p.status !== 'CANCELLED').length
  const a = half('FY2025-26 H1 (Apr-Sep)'), b = half('FY2024-25 H1 (Apr-Sep)')
  rows.push({ n: 12, name: 'Purchase requisitions vs same FY half', target: `${Math.floor(b * 0.9)} (-10%)`, baseline: `${b} PRs (FY2024-25 H1)`, actual: `${a} PRs (FY2025-26 H1, ${((a / b - 1) * 100).toFixed(1)}%)`, status: st(a <= b * 0.9), period: 'FY2025-26 H1, latest complete half', filters: 'PR type, fiscal year, material scope', note: 'Cancelled PRs excluded. H2 of FY2025-26 is incomplete.', assumed: false, unit: 'count' })
  const nom = nomDaysCut(i.kpis, ['2025-10', '2025-11', '2025-12'])
  rows.push({ n: 13, name: 'Net operating margin days: days on hand cut (NOM = DOH*)', target: '>= 1 day cut', baseline: nom ? `${nom.priorAvg.toFixed(1)} d (${nom.priorFy} average month)` : '-', actual: nom ? `${nom.curAvg.toFixed(1)} d (cut ${nom.cut.toFixed(1)} d)` : '-', status: nom ? st(nom.cut >= 1) : 'Not built', period: 'Oct-Dec 2025 (Q3 FY2025-26)', filters: 'Source series: no filters', note: 'Prior-FY average month minus quarter average.', assumed: true, unit: 'days' })
  void kpiSeries
  return rows
}
