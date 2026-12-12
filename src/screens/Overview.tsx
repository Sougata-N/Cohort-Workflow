import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Kpi } from '../data/types'
import { bandSummary, statusSummary, excessValue, sumBy, BAND_NAME, dohOver180 } from '../data/inventory'
import { kpiSeries, shutdownAreas } from '../data/series'
import { inr, num, label, days } from '../data/format'
import { Page, Tile, Grid, Card, Tag, Skeleton, ErrorState, Note } from '../components/ui'
import { Chart, axisStyle } from '../components/Chart'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

export default function Overview() {
  const { scoped, shutdowns } = useData()
  const k = useTable<Kpi>('kpis.json')
  const bands = useMemo(() => bandSummary(scoped), [scoped])
  const status = useMemo(() => statusSummary(scoped), [scoped])
  const total = sumBy(scoped, (m) => m.inventory_value_inr)
  const idle = bands.filter((b) => b.band !== 'ACTIVE').reduce((s, b) => s + b.value, 0)
  const doh = dohOver180(scoped)
  const turn = k.data ? kpiSeries(k.data, 'INVENTORY_TURNOVER') : []
  const gross = k.data ? kpiSeries(k.data, 'GROSS_INVENTORY_VALUE_INR') : []
  const dohS = k.data ? kpiSeries(k.data, 'DAYS_ON_HAND') : []
  const lastTurn = turn.at(-1), lastDoh = dohS.at(-1)
  const noteSrc = 'Source KPI series (simulated baseline): shows all stocked materials, filters do not apply.'

  const trend = useMemo(() => (c: { text: string; muted: string; grid: string; colors: string[]; shade: string }) => {
    const x = gross.map((r) => r.posting_month)
    return {
      grid: { left: 64, right: 16, top: 32, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) }, legend: { top: 0, textStyle: { color: c.muted } },
      xAxis: { type: 'category', data: x, ...axisStyle(c) },
      yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.muted, formatter: (v: number) => `${num(v / 1e7)} Cr` } },
      series: [{ name: 'Gross inventory value', type: 'line', showSymbol: false, data: gross.map((r) => r.kpi_value),
        markArea: { silent: true, label: { color: c.muted, fontSize: 10 }, data: x.length ? shutdownAreas(shutdowns, x[0] + '-01', x.at(-1) + '-31', true, c.shade) : [] } }],
    }
  }, [gross, shutdowns])
  const turnOpt = useMemo(() => (c: { text: string; muted: string; grid: string; colors: string[]; shade: string }) => ({
    grid: { left: 40, right: 16, top: 24, bottom: 28 }, tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: turn.map((r) => r.posting_month), ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c) },
    series: [{ name: 'Inventory turnover', type: 'line', showSymbol: false, color: c.colors[1], data: turn.map((r) => r.kpi_value),
      markArea: { silent: true, data: turn.length ? shutdownAreas(shutdowns, turn[0].posting_month + '-01', turn.at(-1)!.posting_month + '-31', true, c.shade) : [] } }],
  }), [turn, shutdowns])
  const bandOpt = useMemo(() => (c: { text: string; muted: string; grid: string; colors: string[]; shade: string }) => ({
    grid: { left: 64, right: 16, top: 16, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inr(v) },
    xAxis: { type: 'category', data: bands.map((b) => BAND_NAME[b.band]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.muted, formatter: (v: number) => `${num(v / 1e7)} Cr` } },
    series: [{ type: 'bar', data: bands.map((b) => b.value), colorBy: 'data', color: [c.colors[1], c.colors[2], c.colors[3], c.colors[5]] }],
  }), [bands])

  return (
    <Page title="Overview" subtitle="Stock value, idle bands and turnover for plant HZL_DEMO_01 (ZSPR and ZSPN). Tiles on stock follow the filters; turnover and history come from the source KPI series and do not.">
      <FilterBar />
      <Grid cols={4}>
        <Tile label="Gross inventory value" value={inr(total)} full={total} sub={`${scoped.length} stocked materials`} />
        <Tile label="Slow + non moving + obsolete" value={inr(idle)} full={idle} tone={idle > 0 ? 'warning' : undefined} sub={total ? `${((idle / total) * 100).toFixed(1)}% of value (rule bands*)` : undefined} />
        <Tile label="Excess above max (overstock only)" value={inr(excessValue(scoped))} full={excessValue(scoped)} sub="Overstock = available > 1.5 x max" />
        <Tile label="Days on hand above 180" value={String(doh.length)} sub="materials" tone={doh.length ? 'warning' : undefined} />
        <Tile label="Inventory turnover (latest)" value={lastTurn ? num(lastTurn.kpi_value, 2) : '-'} sub={lastTurn?.posting_month} note={noteSrc} />
        <Tile label="Days on hand (latest)" value={lastDoh ? days(lastDoh.kpi_value) : '-'} sub={lastDoh?.posting_month} note={noteSrc} />
        <Tile label="Understock + critical shortage" value={String(status.filter((s) => s.status === 'UNDERSTOCK' || s.status === 'CRITICAL_SHORTAGE').reduce((s, r) => s + r.count, 0))} sub="materials, rule-based" tone="danger" />
        <Tile label="Overstock" value={String(status.find((s) => s.status === 'OVERSTOCK')?.count ?? 0)} sub="materials, rule-based" />
      </Grid>
      <Grid cols={2}>
        <Card title="Gross inventory value by month" tags={<Tag kind="Rule" />}>
          {k.status === 'loading' ? <Skeleton rows={4} /> : k.error ? <ErrorState error={k.error} retry={k.retry} /> : <Chart label="Gross inventory value by month with shutdown shading" option={trend} />}
          <Note>Amber bands are shutdowns. {noteSrc}</Note>
        </Card>
        <Card title="Inventory turnover by month" tags={<Tag kind="Rule" />}>
          {k.status === 'loading' ? <Skeleton rows={4} /> : <Chart label="Inventory turnover by month" option={turnOpt} />}
          <Note>Turnover = trailing 12-month consumption value / average inventory value (source series).</Note>
        </Card>
        <Card title="Value by idle band (follows filters)" tags={<Tag kind="Rule" />}>
          <Chart label="Inventory value by idle band" option={bandOpt} height={240} />
          <Note>Active 0-90, SM 91-180, NM 181-365, Obsolete over 365 days since last issue*. Rules decide the band; source flags are compared in Data quality.</Note>
        </Card>
        <Card title="Status counts (follows filters)" tags={<Tag kind="Rule" />}>
          <DataTable name="overview-status" rowKey={(r) => r.status} rows={status} cols={[
            { key: 's', header: 'Status', value: (r) => label(r.status) }, { key: 'c', header: 'Materials', num: true, value: (r) => r.count },
            { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.value, render: (r) => <span title={String(r.value)}>{inr(r.value)}</span> }]} />
        </Card>
      </Grid>
    </Page>
  )
}
