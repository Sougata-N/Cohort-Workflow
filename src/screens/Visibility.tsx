import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { OpenPo, WarehouseStock, ForecastDay } from '../data/types'
import { belowRop, overdueOpenPos, qtyByUom, dohOver180, isOverstock, sumBy } from '../data/inventory'
import { projectedMonthEnd } from '../data/insights'
import { inr, num, label } from '../data/format'
import { Page, Tile, Grid, Card, Badge, Tag, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

const MONTHS = ['2026-01', '2026-02', '2026-03']
const tone = (s: string) => (s === 'CRITICAL_SHORTAGE' ? 'danger' : s === 'UNDERSTOCK' ? 'warning' : s === 'OVERSTOCK' ? 'info' : '')

export default function Visibility() {
  const { scoped, pipeline, filters, ids, dims } = useData()
  const wh = useTable<WarehouseStock>('warehouse_stock.json')
  const pos = useTable<OpenPo>('open_pos.json')
  const fc = useTable<ForecastDay>('forecast.json')
  const rop = useMemo(() => belowRop(scoped, pipeline), [scoped, pipeline])
  const short = scoped.filter((m) => m.status_rule === 'UNDERSTOCK' || m.status_rule === 'CRITICAL_SHORTAGE')
  const over = scoped.filter(isOverstock)
  const odue = useMemo(() => (pos.data ? overdueOpenPos(pos.data, ids, filters.prt) : []), [pos.data, ids, filters.prt])
  const whRows = useMemo(() => {
    const m = new Map<string, { id: string; uom: string; mats: number; qty: number; value: number }>()
    for (const r of (wh.data ?? []).filter((r) => ids.has(r.material_id))) {
      const k = `${r.storage_location_id}|${r.uom}`, e = m.get(k) ?? { id: r.storage_location_id, uom: r.uom, mats: 0, qty: 0, value: 0 }
      e.mats++; e.qty += r.available_qty; e.value += r.inventory_value_inr; m.set(k, e)
    }
    return [...m.values()].sort((a, b) => b.value - a.value)
  }, [wh.data, ids])
  const proj = useMemo(() => (fc.data && pos.data ? projectedMonthEnd(scoped, pos.data, fc.data, MONTHS) : []), [scoped, fc.data, pos.data])
  const whName = (id: string) => dims.storage_locations.find((s) => s.storage_location_id === id)?.storage_location_desc ?? id
  const covered = rop.filter((r) => r.covered).length

  return (
    <Page title="Visibility" subtitle="Where stock stands now: shortages, overstock, reorder point, pipeline and projected month-end stock. Statuses are rule-based; source flags that disagree are listed under Data quality.">
      <FilterBar />
      <Grid cols={5}>
        <Tile label="Understock + critical shortage" value={String(short.length)} tone={short.length ? 'danger' : undefined} sub={`${scoped.filter((m) => m.status_rule === 'CRITICAL_SHORTAGE').length} critical (VITAL below safety stock*)`} />
        <Tile label="Overstock" value={String(over.length)} sub={`Excess ${inr(sumBy(over, (m) => m.excess_value_inr))}`} full={sumBy(over, (m) => m.excess_value_inr)} />
        <Tile label="At or below reorder point" value={String(rop.length)} tone={rop.length ? 'warning' : undefined} sub={`${covered} covered by open POs`} />
        <Tile label="Days on hand above 180" value={String(dohOver180(scoped).length)} sub="materials" />
        <Tile label="Overdue open POs" value={String(odue.length)} sub="promised date before as-of" tone={odue.length ? 'warning' : undefined} />
      </Grid>

      <Card title="At or below reorder point" tags={<Tag kind="Rule" />}>
        <DataTable name="below-rop" rowKey={(r) => r.m.material_id} rows={rop} cols={[
          { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'd', header: 'Description', value: (r) => r.m.material_description },
          { key: 'cr', header: 'Criticality', value: (r) => r.m.criticality, render: (r) => label(r.m.criticality) },
          { key: 'st', header: 'Status', value: (r) => r.m.status_rule, render: (r) => <Badge tone={tone(r.m.status_rule)}>{label(r.m.status_rule)}</Badge> },
          { key: 'u', header: 'UoM', value: (r) => r.m.uom },
          { key: 'a', header: 'Available', num: true, value: (r) => r.m.available_qty, render: (r) => num(r.m.available_qty) },
          { key: 'po', header: 'Open PO qty', num: true, value: (r) => r.openPo, render: (r) => num(r.openPo) },
          { key: 'rop', header: 'ROP', num: true, value: (r) => r.rop, render: (r) => num(r.rop) },
          { key: 'cv', header: 'Pipeline', value: (r) => (r.covered ? 'Covered' : 'Not covered'), render: (r) => r.covered ? <Badge tone="success" title="Stock plus open PO quantity reaches the reorder point">Covered by pipeline</Badge> : <Badge tone="danger">Shortfall {num(r.shortfall)}</Badge> },
        ]} />
        <Note>Covered by pipeline = available plus open PO quantity is at or above the reorder point; the PO may still arrive after the need date, so check promised dates below.</Note>
      </Card>

      <Grid cols={2}>
        <Card title="Stock by warehouse and unit" tags={<Tag kind="Rule" />}>
          {wh.status === 'loading' ? <Skeleton /> : wh.error ? <ErrorState error={wh.error} retry={wh.retry} /> :
            <DataTable name="warehouse-stock" rowKey={(r) => r.id + r.uom} rows={whRows} cols={[
              { key: 'w', header: 'Warehouse', value: (r) => whName(r.id) }, { key: 'u', header: 'UoM', value: (r) => r.uom },
              { key: 'm', header: 'Materials', num: true, value: (r) => r.mats }, { key: 'q', header: 'Quantity', num: true, value: (r) => r.qty, render: (r) => num(r.qty) },
              { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.value, render: (r) => <span title={String(r.value)}>{inr(r.value)}</span> }]} />}
          <Note>Quantities stay per unit of measure; they are never added across EA, SET and L. Quantity in scope: {Object.entries(qtyByUom(scoped, (m) => m.available_qty)).map(([u, q]) => `${num(q)} ${u}`).join(', ') || '-'}.</Note>
        </Card>
        <Card title="Open POs past promised date" tags={<Tag kind="Rule" />}>
          {pos.status === 'loading' ? <Skeleton /> : <DataTable name="overdue-open-pos" rowKey={(r) => r.po_number + r.po_item} rows={odue} empty="No overdue open POs in this scope" cols={[
            { key: 'p', header: 'PO', value: (r) => r.po_number }, { key: 'm', header: 'Material', value: (r) => r.material_id }, { key: 't', header: 'PR type', value: (r) => r.pr_type },
            { key: 'd', header: 'Promised', value: (r) => r.promised_delivery_date }, { key: 'o', header: 'Open qty', num: true, value: (r) => r.open_qty, render: (r) => `${num(r.open_qty)} ${r.uom}` },
            { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.pipeline_value_inr, render: (r) => <span title={String(r.pipeline_value_inr)}>{inr(r.pipeline_value_inr)}</span> }]} />}
        </Card>
      </Grid>

      <Card title="Projected month-end stock, Jan-Mar 2026" tags={<><Tag kind="Prediction" /><Badge>Floored at 0</Badge></>}>
        {fc.status === 'loading' || pos.status === 'loading' ? <Skeleton rows={5} /> : fc.error ? <ErrorState error={fc.error} retry={fc.retry} /> :
          <DataTable name="projected-month-end" rowKey={(r) => r.m.material_id} rows={proj.filter((p) => p.moving)} cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'd', header: 'Description', value: (r) => r.m.material_description }, { key: 'u', header: 'UoM', value: (r) => r.m.uom },
            { key: 's', header: 'Stock now', num: true, value: (r) => r.m.available_qty, render: (r) => num(r.m.available_qty) },
            ...MONTHS.map((mo, i) => ({ key: mo, header: `End ${mo}`, num: true, value: (r: (typeof proj)[0]) => Math.round(r.proj[i]), render: (r: (typeof proj)[0]) => <span className={r.proj[i] === 0 ? 'text-danger font-semibold' : ''}>{num(r.proj[i])}</span> })),
          ]} />}
        <Note>Open stock + open PO quantity due by month-end (promised dates) - cumulative adjusted forecast, never below 0. A zero means the forecast empties the stock before the next receipt. Not backtested at stock level: the demand backtest is on the Backtest screen.</Note>
      </Card>
    </Page>
  )
}
