import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { RopChange, Requirement } from '../data/types'
import { ropFlags } from '../data/inventory'
import { suggestedRop } from '../data/insights'
import { num, pct100, label } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

export default function Rop() {
  const { scoped, ids } = useData()
  const h = useTable<RopChange>('rop_history.json')
  const rq = useTable<Requirement>('requirement_forecast.json')
  const rows = useMemo(() => (h.data ?? []).filter((r) => ids.has(r.material_id)).sort((a, b) => b.change_date.localeCompare(a.change_date)), [h.data, ids])
  const flagged = useMemo(() => ropFlags(h.data ?? [], ids), [h.data, ids])
  const sug = useMemo(() => suggestedRop(scoped, rq.data ?? []), [scoped, rq.data])
  return (
    <Page title="ROP history and suggested ROP" subtitle="Reorder point changes at plant HZL_DEMO_01, and a suggested ROP and safety stock compared with the current values. Differences above 10% are flagged for review.">
      <FilterBar ignored={['prt', 'fy']} />
      <Grid cols={3}>
        <Tile label="ROP changes in scope" value={String(rows.length)} sub="Apr 2024 to Dec 2025" />
        <Tile label="Changes above 10%" value={String(flagged.length)} tone={flagged.length ? 'warning' : undefined} sub="flagged for review" />
        <Tile label="Suggested ROP differs by more than 10%" value={String(sug.filter((s) => s.flag).length)} sub={`of ${sug.length} materials compared`} tone="warning" />
      </Grid>
      <Card title="Suggested ROP and safety stock vs current" tags={<><Tag kind="Rule" /><Badge>Assumed*: z = 1.65</Badge></>}>
        {rq.status === 'loading' ? <Skeleton /> : rq.error ? <ErrorState error={rq.error} retry={rq.retry} /> :
          <DataTable name="suggested-rop" rowKey={(r) => r.m.material_id} rows={sug} cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'u', header: 'UoM', value: (r) => r.m.uom },
            { key: 'cs', header: 'Current SS', num: true, value: (r) => r.curSs, render: (r) => num(r.curSs) }, { key: 'ss', header: 'Suggested SS', num: true, value: (r) => r.ss, render: (r) => num(r.ss) },
            { key: 'cr', header: 'Current ROP', num: true, value: (r) => r.curRop, render: (r) => num(r.curRop) }, { key: 'rop', header: 'Suggested ROP', num: true, value: (r) => r.rop, render: (r) => num(r.rop) },
            { key: 'd', header: 'Difference', num: true, value: (r) => r.diff * 100, render: (r) => pct100(r.diff * 100) },
            { key: 'f', header: 'Flag', value: (r) => (r.flag ? 'Review' : ''), render: (r) => (r.flag ? <Badge tone="warning">Review: over 10%</Badge> : <Badge tone="success">Within 10%</Badge>) }]} />}
        <Note>Suggested ROP = average 2025 daily demand x mean PO-to-GR lead time + suggested safety stock (1.65 x sqrt(L x sd_d^2 + d^2 x sd_L^2)*). Materials without a forecast, lead time or plant parameters are not compared.</Note>
      </Card>
      <Card title="ROP change history" tags={<Tag kind="Rule" />}>
        {h.status === 'loading' ? <Skeleton /> : h.error ? <ErrorState error={h.error} retry={h.retry} /> :
          <DataTable name="rop-history" rowKey={(r) => r.material_id + r.change_date} rows={rows} limit={100} cols={[
            { key: 'd', header: 'Date', value: (r) => r.change_date }, { key: 'm', header: 'Material', value: (r) => r.material_id }, { key: 'u', header: 'UoM', value: (r) => r.uom },
            { key: 'o', header: 'Old ROP', num: true, value: (r) => r.old_reorder_point_qty, render: (r) => num(r.old_reorder_point_qty) }, { key: 'n', header: 'New ROP', num: true, value: (r) => r.new_reorder_point_qty, render: (r) => num(r.new_reorder_point_qty) },
            { key: 'c', header: 'Change', num: true, value: (r) => r.change_pct, render: (r) => <span className={Math.abs(r.change_pct) > 10 ? 'text-warning font-semibold' : ''}>{pct100(r.change_pct)}</span> },
            { key: 'l', header: 'Lead time (d)', num: true, value: (r) => r.lead_time_days }, { key: 'r', header: 'Reason', value: (r) => label(r.change_reason) }]} />}
      </Card>
    </Page>
  )
}
