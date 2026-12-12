import { useMemo } from 'react'
import { useTable } from '../data/loader'
import type { Kpi, ObsoleteRow, PurchaseReq, RopChange, Requirement, MetricRow, Initiative } from '../data/types'
import { useData } from '../data/context'
import { kpiTable } from '../data/kpiTable'
import { kpiSeries } from '../data/series'
import { Page, Card, Badge, Skeleton, ErrorState, Note, Tag } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'
import { PayCard } from '../components/PayCard'
import { KpiBreakdown } from '../components/KpiBreakdown'
import { reduceKpi, nomDaysCut } from '../data/kpis'
import { sumBy } from '../data/inventory'
import { inr } from '../data/format'

const CHARTS = [{ code: 'GROSS_INVENTORY_VALUE_INR', t: 'Gross inventory value (KPI 1)', cut: 0.1 }, { code: 'NON_MOVING_VALUE_INR', t: 'Non-moving inventory (KPI 2)', cut: 0.1 }, { code: 'SLOW_MOVING_VALUE_INR', t: 'Slow-moving inventory (KPI 3)', cut: 0.2 }, { code: 'DAYS_ON_HAND', t: 'Days on hand (KPI 13)', cut: 0 }]

export default function Kpis() {
  const { mats } = useMats()
  const k = useTable<Kpi>('kpis.json'), ob = useTable<ObsoleteRow>('obsolete_since.json'), pr = useTable<PurchaseReq>('purchase_requisitions.json')
  const rop = useTable<RopChange>('rop_history.json'), rq = useTable<Requirement>('requirement_forecast.json'), me = useTable<MetricRow>('forecast_metrics.json'), ini = useTable<Initiative>('initiatives.json')
  const ready = [k, ob, pr, rop, rq, me, ini].every((x) => x.status === 'ready')
  const err = [k, ob, pr, rop, rq, me, ini].find((x) => x.error)
  const rows = useMemo(() => (ready ? kpiTable({ kpis: k.data!, mats, obs: ob.data!, prs: pr.data!, rop: rop.data!, reqs: rq.data!, metrics: me.data!, ini: ini.data! }) : []), [ready, mats])
  const pay = useMemo(() => {
    if (!ready) return null
    const q = ['2025-10', '2025-11', '2025-12'], v = kpiSeries(k.data!, 'GROSS_INVENTORY_VALUE_INR').filter((r) => q.includes(r.posting_month))
    const smi = kpiSeries(k.data!, 'SLOW_MOVING_VALUE_INR'), nom = nomDaysCut(k.data!, q), doh = kpiSeries(k.data!, 'DAYS_ON_HAND').filter((r) => q.includes(r.posting_month))
    if (!nom) return null
    return { nomDays: Math.max(0, nom.cut), avgValue: sumBy(v, (r) => r.kpi_value) / v.length, avgDoh: sumBy(doh, (r) => r.kpi_value) / doh.length, smiNow: smi.find((r) => r.posting_month === '2025-12')!.kpi_value, smiPrev: smi.find((r) => r.posting_month === '2025-09')!.kpi_value,
      netInitiatives: sumBy(ini.data!.filter((i) => i.effective_date >= '2025-10-01' && i.effective_date <= '2025-12-31'), (i) => (i.effect === 'DECREASE' ? -1 : 1) * i.inventory_value_impact_inr), quarter: 'Oct-Dec 2025 (Q3 FY2025-26)' }
  }, [ready])
  return (
    <Page title="KPIs" subtitle="Baseline, target, actual, status and period for each KPI. Baselines for KPIs 1-3 are the lowest month-end of the prior fiscal year; KPIs 5-11 have no baseline (N/A). Assumed items keep their *. Source series are a simulated baseline, not company performance.">
      <FilterBar ignored={['wh', 'cat', 'grp', 'mat', 'type', 'crit', 'cls', 'sd', 'prt', 'fy']} />
      {!ready && !err ? <Skeleton rows={8} /> : err ? <ErrorState error={err.error!} retry={err.retry} /> : (<>
        <Card title="KPI scorecard" tags={<Tag kind="Rule" />}>
          <DataTable name="kpi-scorecard" rowKey={(r) => String(r.n)} rows={rows} limit={20} cols={[
            { key: 'n', header: '#', value: (r) => r.n }, { key: 'k', header: 'KPI', value: (r) => r.name },
            { key: 'b', header: 'Baseline', value: (r) => r.baseline }, { key: 't', header: 'Target', value: (r) => r.target }, { key: 'a', header: 'Actual', value: (r) => r.actual },
            { key: 's', header: 'Status', value: (r) => r.status, render: (r) => <Badge tone={r.status === 'On target' ? 'success' : r.status === 'Off target' ? 'danger' : ''}>{r.status}</Badge> },
            { key: 'p', header: 'Period', value: (r) => r.period }, { key: 'f', header: 'Filters supported', value: (r) => r.filters }, { key: 'x', header: 'Note', value: (r) => r.note }]} />
          <Note>Small-base percentages: read the INR beside them. KPIs 6, 7 and 10 are Not built because the T3 scoring output is not in public/data/. The KPI filters named in the brief (warehouse, type, group, criticality) cannot be applied to the monthly source series; they are stated per KPI above and never shown as a wrong number.</Note>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {CHARTS.map((c) => <KpiChart key={c.code} {...c} rows={k.data!} />)}
        </div>
        <KpiBreakdown />
        {pay && <PayCard input={pay} />}
        <Card title="Listed initiatives (netted out of KPI commentary)" tags={<Badge>Simulated data</Badge>}>
          <DataTable name="initiatives" rowKey={(r) => r.initiative_id + r.material_id + r.inventory_value_impact_inr} rows={ini.data!} cols={[
            { key: 'i', header: 'Initiative', value: (r) => r.initiative_name }, { key: 'm', header: 'Material', value: (r) => r.material_id }, { key: 'd', header: 'Effective', value: (r) => r.effective_date }, { key: 'e', header: 'Effect', value: (r) => r.effect },
            { key: 'v', header: 'Value impact (INR)', num: true, value: (r) => r.inventory_value_impact_inr, render: (r) => <span title={String(r.inventory_value_impact_inr)}>{inr(r.inventory_value_impact_inr)}</span> }]} />
        </Card></>)}
    </Page>
  )
}
const useMats = () => { const { materials } = useData(); return { mats: materials } }

function KpiChart({ code, t, cut, rows }: { code: string; t: string; cut: number; rows: Kpi[] }) {
  const s = kpiSeries(rows, code), c = reduceKpi(rows, code, cut)
  const money = code !== 'DAYS_ON_HAND'
  const opt = useMemo(() => (col: { muted: string; grid: string; colors: string[] }) => ({
    grid: { left: 56, right: 16, top: 32, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => (money ? inr(v) : v.toFixed(1)) }, legend: { top: 0, textStyle: { color: col.muted } },
    xAxis: { type: 'category', data: s.map((r) => r.posting_month), ...axisStyle(col) }, yAxis: { type: 'value', ...axisStyle(col), axisLabel: { color: col.muted, formatter: (v: number) => (money ? `${(v / 1e7).toFixed(0)} Cr` : String(v)) } },
    series: [{ name: 'Actual (month-end)', type: 'line', showSymbol: false, data: s.map((r) => r.kpi_value) },
      ...(c && cut ? [{ name: `Target (-${cut * 100}% vs ${c.baseFy} lowest)`, type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: s.map(() => c.target) }] : [])],
  }), [s, c, money, cut])
  return <Card title={t} tags={<Badge>FY24-26 monthly</Badge>}><Chart label={`${t} history against target`} option={opt} height={220} /></Card>
}
