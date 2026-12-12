import { useMemo, useState } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Requirement, Project } from '../data/types'
import { inr, num, label } from '../data/format'
import { sumBy } from '../data/inventory'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

const HORIZONS = ['31 Mar 2026', '30 Jun 2026', '31 Dec 2026']

export default function Requirements() {
  const { ids } = useData()
  const r = useTable<Requirement>('requirement_forecast.json')
  const p = useTable<Project>('projects.json')
  const [h, setH] = useState(HORIZONS[2])
  const rows = useMemo(() => (r.data ?? []).filter((x) => ids.has(x.material_id) && x.horizon_label === h), [r.data, ids, h])
  const gross = sumBy(rows, (x) => x.gross_requirement_inr), net = sumBy(rows, (x) => x.net_requirement_inr)
  const now = rows.filter((x) => x.pr_timing === 'Raise now (overdue)').length
  const proj = (p.data ?? []).filter((x) => ids.has(x.material_id))
  const qtyUnit = (f: (x: Requirement) => number) => ['EA', 'SET', 'L'].map((u) => [u, sumBy(rows.filter((x) => x.uom === u), f)] as const).filter(([, v]) => v).map(([u, v]) => `${num(v)} ${u}`).join(' | ')
  return (
    <Page title="Requirement forecast" subtitle="Gross and net requirement per material to 31 Mar, 30 Jun and 31 Dec 2026 (cumulative from 1 Jan). Projection from the adjusted forecast plus project requirements. Net = max(0, gross + safety stock - stock - open PO due).">
      <FilterBar ignored={['prt', 'fy']} />
      {r.status === 'loading' ? <Skeleton rows={6} /> : r.error ? <ErrorState error={r.error} retry={r.retry} /> : (<>
        <div role="tablist" className="flex gap-1 border-b border-line no-print" aria-label="Horizon">{HORIZONS.map((x) => <button key={x} role="tab" aria-selected={h === x} className="tab" onClick={() => setH(x)}>To {x}</button>)}</div>
        <Grid cols={4}>
          <Tile label={`Gross requirement to ${h}`} value={inr(gross)} full={gross} sub="forecast + project requirements" />
          <Tile label="Net requirement" value={inr(net)} full={net} sub="after safety stock, stock and open PO due" tone="warning" />
          <Tile label="Net quantity by unit" value={qtyUnit((x) => x.net_requirement_qty) || '0'} sub="never added across units" />
          <Tile label="PR date already passed" value={String(now)} sub="materials: Raise now (overdue)" tone={now ? 'danger' : undefined} />
        </Grid>
        <Card title={`Requirement by material, to ${h}`} tags={<Tag kind="Projection" />}>
          <DataTable name={`requirement-${h.replace(/ /g, '-')}`} rowKey={(x) => x.material_id + x.horizon_end} rows={rows} cols={[
            { key: 'id', header: 'Material', value: (x) => x.material_id }, { key: 't', header: 'Type', value: (x) => x.material_type },
            { key: 'b', header: 'Basis', value: (x) => x.demand_basis, render: (x) => x.demand_basis === 'forecast' ? <Badge tone="accent">Forecast</Badge> : <Badge title={x.reason}>Zero + planned</Badge> },
            { key: 'u', header: 'UoM', value: (x) => x.uom },
            { key: 'f', header: 'Adj. forecast', num: true, value: (x) => Math.round(x.adjusted_forecast_qty), render: (x) => num(x.adjusted_forecast_qty) },
            { key: 'pj', header: 'Project qty', num: true, value: (x) => x.project_qty, render: (x) => num(x.project_qty) },
            { key: 'g', header: 'Gross qty', num: true, value: (x) => Math.round(x.gross_requirement_qty), render: (x) => num(x.gross_requirement_qty) },
            { key: 'ss', header: 'Safety stock', num: true, value: (x) => Math.round(x.safety_stock_qty), render: (x) => num(x.safety_stock_qty) },
            { key: 'st', header: 'Stock', num: true, value: (x) => x.stock_qty, render: (x) => num(x.stock_qty) },
            { key: 'po', header: 'Open PO due', num: true, value: (x) => x.open_po_due_qty, render: (x) => num(x.open_po_due_qty) },
            { key: 'n', header: 'Net qty', num: true, value: (x) => Math.round(x.net_requirement_qty), render: (x) => <strong>{num(x.net_requirement_qty)}</strong> },
            { key: 'ni', header: 'Net (INR)', num: true, value: (x) => x.net_requirement_inr, render: (x) => <span title={String(x.net_requirement_inr)}>{inr(x.net_requirement_inr)}</span> },
            { key: 'l', header: 'Lead mean / sd (d)', value: (x) => (x.lead_mean_days == null ? '' : `${x.lead_mean_days.toFixed(0)} / ${x.lead_std_days?.toFixed(0)}`) },
            { key: 'pr', header: 'PR date', value: (x) => x.pr_date, render: (x) => <span className={x.pr_timing?.startsWith('Raise') ? 'text-danger font-semibold' : ''}>{x.pr_date ?? '-'}{x.pr_timing?.startsWith('Raise') ? ' - raise now' : ''}</span> },
            { key: 'r', header: 'Reason', value: (x) => x.reason },
          ]} />
          <Note>Maintenance requirements are inside the forecast (planned maintenance covariate) and are not added again. Safety stock uses z = 1.65 (95%)* from PO-to-GR lead mean and spread. Horizons are cumulative from 1 Jan 2026, so they are not additive. Non-moving, slow moving and obsolete items carry zero demand plus planned requirements, with the reason shown.</Note>
        </Card>
        <Card title="Project requirements (separate from the forecast)" tags={<Badge>Simulated data</Badge>}>
          <DataTable name="project-requirements" rowKey={(x) => x.project_id + x.material_id} rows={proj} cols={[
            { key: 'p', header: 'Project', value: (x) => x.project_name }, { key: 'm', header: 'Material', value: (x) => x.material_id }, { key: 'd', header: 'Due date', value: (x) => x.required_date },
            { key: 'q', header: 'Required', num: true, value: (x) => x.required_qty, render: (x) => `${num(x.required_qty)} ${x.uom}` },
            { key: 'v', header: 'Value (INR)', num: true, value: (x) => x.value_inr, render: (x) => <span title={String(x.value_inr)}>{inr(x.value_inr)}</span> }]} />
          <Note>Projects are counted in gross requirement only in horizons that include their due date. {label('Data origin')}: simulated.</Note>
        </Card>
      </>)}
    </Page>
  )
}
