import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { ObsoleteRow } from '../data/types'
import { bandSummary, obsoleteByFy, BAND_NAME, sumBy } from '../data/inventory'
import { inr, num, label } from '../data/format'
import { Page, Tile, Grid, Card, Badge, Tag, Skeleton, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'
import { Opportunity } from '../components/Opportunity'
import { HorizonBacktest } from '../components/HorizonBacktest'

const HORIZONS = [{ m: 3, d: 90 }, { m: 6, d: 180 }, { m: 12, d: 365 }]

export default function Idle() {
  const { scoped, ids } = useData()
  const ob = useTable<ObsoleteRow>('obsolete_since.json')
  const bands = useMemo(() => bandSummary(scoped), [scoped])
  const total = sumBy(scoped, (m) => m.inventory_value_inr)
  const fy = useMemo(() => (ob.data ? obsoleteByFy(ob.data, ids) : []), [ob.data, ids])
  // Active materials that cross into SM (>90 idle days) or NM (>180) if nothing is issued for the horizon.
  const risk = useMemo(() => scoped.filter((m) => m.idle_band_rule === 'ACTIVE').map((m) => {
    const idle = m.idle_days ?? 0
    return { m, idle, cells: HORIZONS.map((h) => (idle + h.d > 180 ? 'NM' : idle + h.d > 90 ? 'SM' : 'Active')) }
  }), [scoped])
  const atRisk = (i: number) => risk.filter((r) => r.cells[i] !== 'Active')
  const fyOpt = useMemo(() => (c: { muted: string; grid: string; colors: string[] }) => ({
    grid: { left: 64, right: 16, top: 16, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) },
    xAxis: { type: 'category', data: fy.map((r) => r.fy), ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.muted, formatter: (v: number) => `${num(v / 1e7)} Cr` } },
    series: [{ type: 'bar', name: 'Newly obsolete value', data: fy.map((r) => r.value), color: c.colors[3] }],
  }), [fy])
  const rows = scoped.filter((m) => m.idle_band_rule !== 'ACTIVE').sort((a, b) => b.inventory_value_inr - a.inventory_value_inr)

  return (
    <Page title="Idle and obsolete" subtitle="Slow moving, non moving and obsolete stock by rule, obsolete conversion by fiscal year, and which active materials would cross a band if nothing is issued.">
      <FilterBar />
      <Grid cols={4}>
        {bands.map((b) => <Tile key={b.band} label={BAND_NAME[b.band]} value={inr(b.value)} full={b.value} sub={`${b.count} materials${total ? `, ${((b.value / total) * 100).toFixed(1)}% of value` : ''}`} tone={b.band === 'OBSOLETE' && b.count ? 'danger' : b.band === 'NM' && b.count ? 'warning' : undefined} />)}
      </Grid>
      <Opportunity mats={scoped} />
      <Grid cols={2}>
        <Card title="Obsolete conversion by fiscal year" tags={<><Tag kind="Rule" /><Badge>Assumed*</Badge></>}>
          {ob.status === 'loading' ? <Skeleton /> : <>
            <Chart label="Newly obsolete value by fiscal year" option={fyOpt} height={220} />
            <DataTable name="obsolete-conversion-by-fy" rowKey={(r) => r.fy} rows={fy} cols={[{ key: 'f', header: 'Fiscal year', value: (r) => r.fy }, { key: 'c', header: 'Materials', num: true, value: (r) => r.count },
              { key: 'v', header: 'Newly obsolete value (INR)', num: true, value: (r) => r.value, render: (r) => <span title={String(r.value)}>{inr(r.value)}</span> }]} />
            <Note>Value is today's stock value of materials by the fiscal year in which they became obsolete (over 365 days since last issue*). Month-end history by year is not published, so this is not the value on the day of conversion.</Note></>}
        </Card>
        <Card title="Active materials that would turn SM / NM" tags={<><Tag kind="Rule" /><Badge>Projection, not backtested</Badge></>}>
          <DataTable name="active-to-idle-risk" rowKey={(r) => r.m.material_id} rows={risk.filter((r) => r.idle > 0 && r.cells.some((c) => c !== 'Active'))} empty="No active material has gone without an issue" cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'i', header: 'Idle days', num: true, value: (r) => r.idle },
            ...HORIZONS.map((h, i) => ({ key: `h${h.m}`, header: `+${h.m} mo`, value: (r: (typeof risk)[0]) => r.cells[i], render: (r: (typeof risk)[0]) => <Badge tone={r.cells[i] === 'NM' ? 'warning' : r.cells[i] === 'SM' ? 'info' : 'success'}>{r.cells[i]}</Badge> })),
            { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.m.inventory_value_inr, render: (r) => <span title={String(r.m.inventory_value_inr)}>{inr(r.m.inventory_value_inr)}</span> }]} />
          <Note>Lists active materials already without an issue (idle days above 0). Worst case, if no material were issued again, all {risk.length} active materials would turn slow or non moving within 6 months ({HORIZONS.map((h, i) => `${atRisk(i).length} in ${h.m} mo`).join(', ')}); that is a bound, not a prediction. Rule projection from days since last issue; the per-horizon backtest to 31 Dec 2025 is not built (see Plan).</Note>
        </Card>
      </Grid>
      <Card title="Slow moving, non moving and obsolete materials" tags={<Tag kind="Rule" />}>
        <DataTable name="idle-materials" rowKey={(r) => r.material_id} rows={rows} cols={[
          { key: 'id', header: 'Material', value: (r) => r.material_id }, { key: 'd', header: 'Description', value: (r) => r.material_description },
          { key: 'b', header: 'Band (rule)', value: (r) => r.idle_band_rule, render: (r) => <Badge tone={r.idle_band_rule === 'OBSOLETE' ? 'danger' : 'warning'}>{label(r.idle_band_rule)}</Badge> },
          { key: 'f', header: 'Source flag', value: (r) => r.idle_band_flag }, { key: 'i', header: 'Idle days', num: true, value: (r) => r.idle_days },
          { key: 'l', header: 'Last issue', value: (r) => r.last_issue_date }, { key: 'o', header: 'Obsolete since', value: (r) => r.obsolete_since_date },
          { key: 'q', header: 'Qty', num: true, value: (r) => r.available_qty, render: (r) => `${num(r.available_qty)} ${r.uom}` },
          { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.inventory_value_inr, render: (r) => <span title={String(r.inventory_value_inr)}>{inr(r.inventory_value_inr)}</span> }]} />
      </Card>
      <HorizonBacktest />
    </Page>
  )
}
