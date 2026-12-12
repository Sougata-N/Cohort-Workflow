import { useMemo, useState } from 'react'
import { useIdleHistory } from '../data/useHistory'
import { useTable } from '../data/loader'
import type { ObsoleteRow } from '../data/types'
import { breakdown, obsoleteConversion, DIMS, type Dim } from '../data/kpiBreakdown'
import { priorFy } from '../data/kpis'
import { fiscalYear } from '../data/series'
import { inr, label } from '../data/format'
import { useData } from '../data/context'
import { Card, Tag, Badge, Skeleton, ErrorState, Note } from './ui'
import { DataTable } from './DataTable'

/** KPI 1-4 by warehouse, material type, material group and criticality. Month-end history is rebuilt from stock_monthly and daily issues. */
export function KpiBreakdown() {
  const [dim, setDim] = useState<Dim>('storage_location_id')
  const { asOf } = useData()
  const h = useIdleHistory(), ob = useTable<ObsoleteRow>('obsolete_since.json')
  const rows = useMemo(() => (h.monthly ? breakdown(h.mats, h.monthly, dim) : []), [h.mats, h.monthly, dim])
  const conv = useMemo(() => (ob.data ? obsoleteConversion(h.mats, ob.data, dim) : null), [ob.data, h.mats, dim])
  const cur = fiscalYear(asOf), base = priorFy(cur)
  const members = [...new Set(rows.map((r) => r.member))]
  const k4 = members.map((m) => ({ member: m, base: conv?.get(m)?.get(base) ?? 0, cur: conv?.get(m)?.get(cur) ?? 0 }))
  const err = h.error ?? ob.error
  return (
    <Card title="KPI 1-4 by warehouse, type, group and criticality" tags={<><Tag kind="Rule" /><Badge>Simulated data</Badge></>}
      actions={<div role="tablist" aria-label="Split by" className="flex gap-1 flex-wrap">{DIMS.map((d) => <button key={d.key} role="tab" className="tab" aria-selected={dim === d.key} onClick={() => setDim(d.key)}>{d.label}</button>)}</div>}>
      {(h.loading || (!ob.data && !ob.error)) && !err ? <Skeleton rows={5} /> : err ? <ErrorState error={err} retry={() => { h.retry(); ob.retry() }} /> : (<>
        <DataTable name={`kpi-1-3-by-${dim}`} rowKey={(r) => r.member + r.n} rows={rows} limit={30} cols={[
          { key: 'm', header: DIMS.find((d) => d.key === dim)!.label, value: (r) => r.member, render: (r) => label(r.member) },
          { key: 'k', header: 'KPI', value: (r) => `${r.n} ${r.kpi}` },
          { key: 'b', header: 'Baseline (INR)', num: true, value: (r) => r.baseline, render: (r) => <span title={String(r.baseline)}>{inr(r.baseline)}</span> },
          { key: 't', header: 'Target (INR)', num: true, value: (r) => r.target, render: (r) => <span title={String(r.target)}>{inr(r.target)}</span> },
          { key: 'a', header: 'Actual (INR)', num: true, value: (r) => r.actual, render: (r) => <span title={String(r.actual)}>{inr(r.actual)}</span> },
          { key: 'd', header: 'Change vs baseline (INR)', num: true, value: (r) => r.delta, render: (r) => <span title={String(r.delta)}>{inr(r.delta)}</span> },
          { key: 'c', header: 'Change (%)', num: true, value: (r) => r.change * 100, render: (r) => `${(r.change * 100).toFixed(1)}%` },
          { key: 's', header: 'Status', value: (r) => (r.met ? 'On target' : 'Off target'), render: (r) => <Badge tone={r.met ? 'success' : 'danger'}>{r.met ? 'On target' : 'Off target'}</Badge> },
          { key: 'p', header: 'Period', value: (r) => `${r.month} vs lowest ${base} month-end` },
        ]} />
        <Note>Baseline = lowest month-end of {base} for that row, target = baseline less 10% (KPI 1 gross, KPI 2 non-moving) or 20% (KPI 3 slow-moving), actual = {rows[0]?.month ?? 'latest'} month-end. Where the baseline is small, read the INR beside the percentage. A zero baseline gives a 0% change whatever the actual. Month-end values are rebuilt from stock_monthly and daily issues with the 90 / 180 / 365-day rule and match the published KPI series for the whole plant. Rule-based; sub-totals are not added to plant ratios.</Note>
        <h4 className="card-title mt-4 !mb-2">KPI 4: newly obsolete value by fiscal year*</h4>
        <DataTable name={`kpi-4-by-${dim}`} rowKey={(r) => r.member} rows={k4} cols={[
          { key: 'm', header: DIMS.find((d) => d.key === dim)!.label, value: (r) => r.member, render: (r) => label(r.member) },
          { key: 'b', header: `${base} (baseline, INR)`, num: true, value: (r) => r.base, render: (r) => <span title={String(r.base)}>{inr(r.base)}</span> },
          { key: 't', header: 'Target: 5% below baseline', num: true, value: (r) => r.base * 0.95, render: (r) => inr(r.base * 0.95) },
          { key: 'c', header: `${cur} to date (INR)`, num: true, value: (r) => r.cur, render: (r) => <span title={String(r.cur)}>{inr(r.cur)}</span> },
          { key: 's', header: 'Status', value: (r) => (r.cur <= r.base * 0.95 ? 'On target' : 'Off target'), render: (r) => <Badge tone={r.cur <= r.base * 0.95 ? 'success' : 'danger'}>{r.cur <= r.base * 0.95 ? 'On target' : 'Off target'}</Badge> },
        ]} />
        <Note>Value is today's stock value of materials by the fiscal year of their obsolete-since date*, so it is not the value on the day of conversion.</Note>
      </>)}
    </Card>
  )
}
