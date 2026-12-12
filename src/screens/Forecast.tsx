import { useMemo, useState } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { ForecastDay } from '../data/types'
import { num, label } from '../data/format'
import { Page, Card, Tag, Badge, Skeleton, ErrorState, Note, Grid, Tile } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'

/** 2026 daily forecast: original and adjusted with the P10-P90 band, per unit, shutdown days shaded. Prediction. */
export default function Forecast() {
  const { scoped, ids, shutdowns, filters } = useData()
  const single = !!filters.mat
  const f = useTable<ForecastDay>('forecast.json')
  const [uom, setUom] = useState('EA')
  const [view, setView] = useState<'daily' | 'monthly'>('monthly')
  const rows = useMemo(() => (f.data ?? []).filter((r) => ids.has(r.material_id)), [f.data, ids])
  const uoms = [...new Set(rows.map((r) => r.uom))].sort()
  const u: string = uoms.includes(uom as never) ? uom : uoms[0] ?? 'EA'
  const series = useMemo(() => {
    const by = new Map<string, { o: number; a: number; p10: number; p90: number; sd: number }>()
    for (const r of rows) {
      if (r.uom !== u) continue
      const key = view === 'daily' ? r.ds : r.ds.slice(0, 7)
      const e = by.get(key) ?? { o: 0, a: 0, p10: 0, p90: 0, sd: 0 }
      e.o += r.original_qty; e.a += r.adjusted_qty; e.p10 += r.p10_adjusted_qty; e.p90 += r.p90_adjusted_qty; e.sd = Math.max(e.sd, r.shutdown_day); by.set(key, e)
    }
    return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows, u, view])
  const total = (k: 'o' | 'a') => series.reduce((s, [, e]) => s + e[k], 0)
  const corrections = useMemo(() => {
    const m = new Map<string, { id: string; o: number; a: number; uom: string; type: string }>()
    for (const r of rows) { const e = m.get(r.material_id) ?? { id: r.material_id, o: 0, a: 0, uom: r.uom, type: r.demand_type }; e.o += r.original_qty; e.a += r.adjusted_qty; m.set(r.material_id, e) }
    return [...m.values()].filter((e) => Math.abs(e.a - e.o) > 0.5).sort((x, y) => Math.abs(y.a - y.o) - Math.abs(x.a - x.o))
  }, [rows])
  const opt = useMemo(() => (c: { muted: string; grid: string; colors: string[]; shade: string }) => {
    const x = series.map(([k]) => k)
    const shade = view === 'daily'
      ? shutdownAreas2(shutdowns, c.shade, false)
      : shutdownAreas2(shutdowns, c.shade, true)
    return {
      grid: { left: 64, right: 16, top: 36, bottom: 28 }, tooltip: { trigger: 'axis' }, legend: { top: 0, textStyle: { color: c.muted } },
      xAxis: { type: 'category', data: x, ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c), name: u, nameTextStyle: { color: c.muted } },
      series: [
        ...(single ? [
          { name: 'P10 (adjusted)', type: 'line', data: series.map(([, e]) => e.p10), showSymbol: false, lineStyle: { opacity: 0 }, stack: 'band', color: c.colors[0] },
          { name: 'P10-P90 band', type: 'line', data: series.map(([, e]) => Math.max(0, e.p90 - e.p10)), showSymbol: false, lineStyle: { opacity: 0 }, stack: 'band', areaStyle: { opacity: 0.18 }, color: c.colors[0] },
        ] : []),
        { name: 'Original forecast', type: 'line', data: series.map(([, e]) => e.o), showSymbol: false, lineStyle: { type: 'dashed' }, color: c.colors[5] },
        { name: 'Adjusted forecast', type: 'line', data: series.map(([, e]) => e.a), showSymbol: false, color: c.colors[0], markArea: { silent: true, data: shade.filter((a) => x.includes(String((a[0] as { xAxis: string }).xAxis)) || view === 'daily') } },
      ],
    }
  }, [series, u, view, shutdowns, single])
  return (
    <Page title="Demand forecast 2026" subtitle="Daily net consumption forecast from the Context Flow time-series experiment, horizon 365 days (2026-01-01 to 2026-12-31), moving items only. This is a prediction, not an actual.">
      <FilterBar ignored={['prt', 'fy']} />
      {f.status === 'loading' ? <Skeleton rows={6} /> : f.error ? <ErrorState error={f.error} retry={f.retry} /> : (
        <>
          <Grid cols={4}>
            <Tile label={`Original forecast 2026 (${u})`} value={num(total('o'))} sub="prediction" />
            <Tile label={`Adjusted forecast 2026 (${u})`} value={num(total('a'))} sub="after monthly deviation correction" />
            <Tile label="Moving items in scope" value={String(new Set(rows.map((r) => r.material_id)).size)} sub={`of ${scoped.length} stocked`} />
            <Tile label="Not forecast" value={String(scoped.length - new Set(rows.map((r) => r.material_id)).size)} sub="obsolete, non moving: zero plus planned requirements" />
          </Grid>
          <Card title={`Forecast with P10-P90 band (${u})`} tags={<><Tag kind="Prediction" /><Badge>{single ? 'Band recalibrated; 72.5% out of sample (target 75-85%)' : 'Band: select one material'}</Badge></>}
            actions={<><div role="tablist" className="flex">{(['monthly', 'daily'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} className="tab" onClick={() => setView(v)}>{label(v)}</button>)}</div>
              <select className="field !w-24" aria-label="Unit of measure" value={u} onChange={(e) => setUom(e.target.value)}>{uoms.map((x) => <option key={x}>{x}</option>)}</select></>}>
            {series.length === 0 ? <Note>No forecast rows in this scope.</Note> : <Chart label="2026 forecast with band and shutdown shading" option={opt} height={320} />}
            <Note>Amber bands are planned 2026 shutdowns. The P10-P90 band is drawn only for a single material (pick one in the Material filter): bounds of different materials are never added together. Quantities are in {u} only.</Note>
          </Card>
          <Card title="Materials where the correction changed the forecast" tags={<Tag kind="Prediction" />}>
            <DataTable name="forecast-corrections-2026" rowKey={(r) => r.id} rows={corrections} empty="No corrections in this scope" cols={[
              { key: 'i', header: 'Material', value: (r) => r.id }, { key: 't', header: 'Demand type', value: (r) => r.type, render: (r) => label(r.type) }, { key: 'u', header: 'UoM', value: (r) => r.uom },
              { key: 'o', header: 'Original 2026', num: true, value: (r) => Math.round(r.o), render: (r) => num(r.o) }, { key: 'a', header: 'Adjusted 2026', num: true, value: (r) => Math.round(r.a), render: (r) => num(r.a) },
              { key: 'd', header: 'Change', num: true, value: (r) => Math.round(r.a - r.o), render: (r) => `${r.a >= r.o ? '+' : ''}${num(r.a - r.o)}` }]} />
          </Card>
        </>)}
    </Page>
  )
}
function shutdownAreas2(sd: { shutdown_id: string; planned_start_date: string; planned_end_date: string }[], color: string, monthly: boolean) {
  return sd.filter((s) => s.planned_end_date >= '2026-01-01' && s.planned_start_date <= '2026-12-31').map((s) => [
    { name: s.shutdown_id, xAxis: monthly ? s.planned_start_date.slice(0, 7) : s.planned_start_date, itemStyle: { color } }, { xAxis: monthly ? s.planned_end_date.slice(0, 7) : s.planned_end_date }])
}
