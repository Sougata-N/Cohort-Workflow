import { useMemo, useState } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Budget as B, PlanActual } from '../data/types'
import { inr, pct100, label } from '../data/format'
import { sumBy } from '../data/inventory'
import { fiscalYear } from '../data/series'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'

type Grain = 'month' | 'quarter' | 'fytd'
type Basis = 'cons' | 'pr' | 'po' | 'gr'
const YEARS = [2024, 2025]

/** Budget vs actual. Consumption and PR use budgets.json; PO and GR use plan_vs_actual.json (Variance = Plan - PO). */
export default function Budget() {
  const { filters } = useData()
  const b = useTable<B>('budgets.json')
  const p = useTable<PlanActual>('plan_vs_actual.json')
  const { categories } = useData()
  const [year, setYear] = useState(2025)
  const [grain, setGrain] = useState<Grain>('month')
  const [basis, setBasis] = useState<Basis>('cons')
  const [by, setBy] = useState<'category' | 'group' | 'type'>('category')
  const cat = (g: string) => categories.find((c) => c.material_group === g)?.business_category ?? 'Unmapped'
  const hit = (g: string, t: string) => (!filters.cat || cat(g) === filters.cat) && (!filters.grp || g === filters.grp) && (!filters.type || t === filters.type)
  const rows = useMemo(() => {
    const bud = (b.data ?? []).filter((r) => r.calendar_year === year && hit(r.material_group, r.material_type) && (!filters.fy || r.fiscal_year === filters.fy))
    const plan = (p.data ?? []).filter((r) => Number(r.calendar_month.slice(0, 4)) === year && hit(r.material_group, r.material_type) && (!filters.fy || r.fiscal_year === filters.fy))
    type R = { month: string; group: string; type: string; plan: number; actual: number }
    const out: R[] = basis === 'cons' ? bud.map((r) => ({ month: r.calendar_month, group: r.material_group, type: r.material_type, plan: r.consumption_budget_inr, actual: r.actual_consumption_inr }))
      : basis === 'pr' ? bud.map((r) => ({ month: r.calendar_month, group: r.material_group, type: r.material_type, plan: r.pr_budget_inr, actual: r.actual_pr_inr }))
      : plan.map((r) => ({ month: r.calendar_month, group: r.material_group, type: r.material_type, plan: r.plan_value_inr, actual: basis === 'po' ? r.actual_po_value_inr : r.actual_gr_value_inr }))
    return out
  }, [b.data, p.data, year, basis, filters.cat, filters.grp, filters.type, filters.fy])
  const periodKey = (m: string) => (grain === 'month' ? m : grain === 'quarter' ? `${year}-Q${Math.ceil(Number(m.slice(5)) / 3)}` : fiscalYear(m) + ' to date')
  const fytdRows = grain === 'fytd' ? rows.filter((r) => fiscalYear(r.month) === fiscalYear(`${year}-12`) || fiscalYear(r.month) === fiscalYear(`${year}-03`)) : rows
  const byPeriod = useMemo(() => {
    const m = new Map<string, { k: string; plan: number; actual: number }>()
    for (const r of fytdRows) { const k = periodKey(r.month), e = m.get(k) ?? { k, plan: 0, actual: 0 }; e.plan += r.plan; e.actual += r.actual; m.set(k, e) }
    return [...m.values()].sort((a, c) => a.k.localeCompare(c.k))
  }, [fytdRows, grain])
  const byDim = useMemo(() => {
    const m = new Map<string, { k: string; plan: number; actual: number }>()
    for (const r of rows) { const k = by === 'category' ? cat(r.group) : by === 'group' ? r.group : r.type, e = m.get(k) ?? { k, plan: 0, actual: 0 }; e.plan += r.plan; e.actual += r.actual; m.set(k, e) }
    return [...m.values()].map((e) => ({ ...e, variance: e.plan - e.actual })).sort((a, c) => Math.abs(c.variance) - Math.abs(a.variance))
  }, [rows, by, categories])
  const plan = sumBy(rows, (r) => r.plan), act = sumBy(rows, (r) => r.actual)
  const second = basis === 'po' ? 'PO' : basis === 'gr' ? 'GR' : 'Actual'
  const opt = useMemo(() => (c: { muted: string; grid: string; colors: string[] }) => ({
    grid: { left: 64, right: 16, top: 36, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) }, legend: { top: 0, textStyle: { color: c.muted } },
    xAxis: { type: 'category', data: byPeriod.map((r) => r.k), ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.muted, formatter: (v: number) => `${(v / 1e7).toFixed(0)} Cr` } },
    series: [{ name: 'Plan / budget', type: 'bar', data: byPeriod.map((r) => r.plan) }, { name: second, type: 'bar', data: byPeriod.map((r) => r.actual) }],
  }), [byPeriod, second])
  const varianceLabel = basis === 'po' || basis === 'gr' ? 'Variance = Plan - PO (+ means under plan)' : 'Variance = Budget - Actual (+ means under budget)'
  const loading = b.status === 'loading' || p.status === 'loading'
  const top = byDim.slice(0, 3)
  return (
    <Page title="Budget and plan vs actual" subtitle="Calendar years 2024 and 2025. Consumption and PR use budgets; PO and GR use the plan file. Warehouse and material are not available in these files (N/A).">
      <FilterBar ignored={['wh', 'mat', 'crit', 'cls', 'sd', 'prt']} />
      <div className="flex gap-3 flex-wrap items-end no-print">
        <label><span className="label">Year</span><select className="field !w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
        <label><span className="label">Basis</span><select className="field !w-56" value={basis} onChange={(e) => setBasis(e.target.value as Basis)}><option value="cons">Consumption vs budget</option><option value="pr">PR value vs budget</option><option value="po">PO vs plan</option><option value="gr">GR vs plan</option></select></label>
        <label><span className="label">Period</span><select className="field !w-40" value={grain} onChange={(e) => setGrain(e.target.value as Grain)}><option value="month">Month</option><option value="quarter">Quarter</option><option value="fytd">Fiscal year to date</option></select></label>
        <label><span className="label">Break down by</span><select className="field !w-40" value={by} onChange={(e) => setBy(e.target.value as 'category' | 'group' | 'type')}><option value="category">Category</option><option value="group">Material group</option><option value="type">Material type</option></select></label>
      </div>
      {loading ? <Skeleton rows={6} /> : b.error || p.error ? <ErrorState error={String(b.error ?? p.error)} retry={b.retry} /> : (<>
        <Grid cols={3}>
          <Tile label="Plan / budget" value={inr(plan)} full={plan} sub={`${year}, INR`} /><Tile label={second} value={inr(act)} full={act} sub={`${year}, INR`} />
          <Tile label="Variance" value={inr(plan - act)} full={plan - act} tone={plan - act < 0 ? 'danger' : 'success'} sub={varianceLabel} /></Grid>
        <Card title={`Plan vs ${second.toLowerCase()} by ${grain === 'fytd' ? 'fiscal year to date' : grain}`} tags={<Badge>{varianceLabel}</Badge>}>
          <Chart label="Plan versus actual by period" option={opt} height={260} />
          <DataTable name={`budget-${basis}-${year}-${grain}`} rowKey={(r) => r.k} rows={byPeriod} cols={[{ key: 'k', header: 'Period', value: (r) => r.k },
            { key: 'p', header: 'Plan / budget (INR)', num: true, value: (r) => r.plan, render: (r) => <span title={String(r.plan)}>{inr(r.plan)}</span> }, { key: 'a', header: `${second} (INR)`, num: true, value: (r) => r.actual, render: (r) => <span title={String(r.actual)}>{inr(r.actual)}</span> },
            { key: 'v', header: 'Variance (INR)', num: true, value: (r) => r.plan - r.actual, render: (r) => <span className={r.plan - r.actual < 0 ? 'text-danger' : 'text-success'} title={String(r.plan - r.actual)}>{inr(r.plan - r.actual)}</span> },
            { key: 'pc', header: 'Variance %', num: true, value: (r) => (r.plan ? ((r.plan - r.actual) / r.plan) * 100 : null), render: (r) => (r.plan ? pct100(((r.plan - r.actual) / r.plan) * 100) : '-') }]} />
          <Note>Fiscal year to date: the fiscal year that contains the end of the selected calendar year; months of that year in the file only.</Note>
        </Card>
        <Card title={`Variance by ${by}`} tags={<Tag kind="Rule" />}>
          <DataTable name={`budget-variance-by-${by}`} rowKey={(r) => r.k} rows={byDim} cols={[{ key: 'k', header: label(by), value: (r) => r.k }, { key: 'p', header: 'Plan (INR)', num: true, value: (r) => r.plan, render: (r) => inr(r.plan) }, { key: 'a', header: `${second} (INR)`, num: true, value: (r) => r.actual, render: (r) => inr(r.actual) },
            { key: 'v', header: 'Variance (INR)', num: true, value: (r) => r.variance, render: (r) => <span className={r.variance < 0 ? 'text-danger' : 'text-success'}>{inr(r.variance)}</span> }]} />
          <h3 className="mt-3 mb-1">Largest variances</h3>
          <ul className="grid gap-1 text-sm list-disc pl-4">{top.map((t) => <li key={t.k}><strong>{t.k}</strong>: {inr(t.variance)} {t.variance >= 0 ? 'under' : 'over'} plan ({t.plan ? pct100((Math.abs(t.variance) / t.plan) * 100) : '-'} of plan). The files carry no reason codes, so causes are not stated; HZL to explain*.</li>)}</ul>
        </Card></>)}
    </Page>
  )
}
