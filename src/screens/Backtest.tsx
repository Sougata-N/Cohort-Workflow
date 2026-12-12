import { useMemo, useState } from 'react'
import { useTable, useJson } from '../data/loader'
import type { MetricRow, AdjRow } from '../data/types'
import { useData } from '../data/context'
import { pct, num, label, inr } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'

const METHODS = ['model', 'naive', 'seasonal_naive', 'mean_rate', 'croston_sba']
const MNAME: Record<string, string> = { model: 'Context Flow model', naive: 'Naive', seasonal_naive: 'Seasonal naive', mean_rate: 'Mean rate', croston_sba: 'Croston / SBA' }
const LEVELS = [{ k: 'demand_type', t: 'Demand type' }, { k: 'xyz_class', t: 'XYZ class' }, { k: 'material_group', t: 'Material group' }, { k: 'shutdown', t: 'Shutdown vs normal days' }, { k: 'window_90d', t: 'First 90 days' }, { k: 'window_180d', t: 'First 180 days' }, { k: 'window_365d', t: 'Full 365 days' }, { k: 'material', t: 'Material' }]
interface Cov { native_p10_p90_coverage: Record<string, number>; recalibrated_p10_p90_coverage_insample: Record<string, number>; recalibrated_p10_p90_coverage_out_of_sample_H2_from_H1: Record<string, number> }

/** All backtest figures are 2025 holdout results (train 2022-2024). Labelled as a backtest on every card. */
export default function Backtest() {
  const m = useTable<MetricRow>('forecast_metrics.json')
  const meta = useJson<{ interval: Cov; note: string; winner_by_type: Record<string, string> }>('forecast_metrics.json')
  const adj = useTable<AdjRow>('forecast_adjustment.json')
  const { ids } = useData()
  const [lvl, setLvl] = useState('demand_type')
  const rows = m.data ?? []
  const keys = useMemo(() => [...new Set(rows.filter((r) => r.level === lvl).map((r) => r.key))], [rows, lvl])
  const val = (level: string, key: string, method: string) => rows.find((r) => r.level === level && r.key === key && r.method === method)
  const all = (method: string) => val('all', 'all', method)
  const replay = useMemo(() => (adj.data ?? []).filter((r) => r.period_kind === 'replay_2025' && ids.has(r.material_id)), [adj.data, ids])
  const corrected = replay.filter((r) => r.corrected)
  const gain = corrected.reduce((s, r) => s + (r.gain_inr ?? 0), 0)
  const pooled = useMemo(() => {
    const den = replay.reduce((s, r) => s + Math.abs(r.actual_qty ?? 0), 0)
    const w = (f: (r: AdjRow) => number) => (den ? replay.reduce((s, r) => s + Math.abs(f(r) - (r.actual_qty ?? 0)), 0) / den : 0)
    return { o: w((r) => r.original_qty), a: w((r) => r.adjusted_qty) }
  }, [replay])
  const byMonth = useMemo(() => ['2025-10', '2025-11', '2025-12'].map((mo) => {
    const rs = replay.filter((r) => r.month === mo)
    const wape = (f: (r: AdjRow) => number) => { const den = rs.reduce((s, r) => s + Math.abs(r.actual_qty ?? 0), 0); return den ? rs.reduce((s, r) => s + Math.abs(f(r) - (r.actual_qty ?? 0)), 0) / den : 0 }
    return { mo, series: rs.length, corrected: rs.filter((r) => r.corrected).length, o: wape((r) => r.original_qty), a: wape((r) => r.adjusted_qty) }
  }), [replay])
  const opt = useMemo(() => (c: { muted: string; grid: string; colors: string[] }) => ({
    grid: { left: 48, right: 16, top: 36, bottom: 28 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => pct(v) }, legend: { top: 0, textStyle: { color: c.muted } },
    xAxis: { type: 'category', data: ['90 days', '180 days', '365 days'], ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.muted, formatter: (v: number) => `${(v * 100).toFixed(0)}%` } },
    series: ['model', 'seasonal_naive', 'naive'].map((k) => ({ name: MNAME[k], type: 'bar', data: ['window_90d', 'window_180d', 'window_365d'].map((l) => val(l, 'all', k)?.daily_wape ?? null) })),
  }), [rows])
  const cov = meta.data?.interval
  return (
    <Page title="Backtest and correction" subtitle="Everything on this screen is a BACKTEST: 2025 held out, models trained on 2022-2024 only. Lower WAPE is better. Reported per demand type, not as one RMSE. Backtest figures cover all 76 moving series and do not follow the filters; the Oct-Dec replay does.">
      <FilterBar ignored={['wh', 'cat', 'grp', 'type', 'crit', 'cls', 'sd', 'prt', 'fy']} />
      {m.status === 'loading' ? <Skeleton rows={6} /> : m.error ? <ErrorState error={m.error} retry={m.retry} /> : (<>
        <Grid cols={4}>
          <Tile label="Daily WAPE, model" value={pct(all('model')?.daily_wape)} sub="backtest 2025, all series" />
          <Tile label="Daily WAPE, seasonal naive" value={pct(all('seasonal_naive')?.daily_wape)} sub="best simple baseline on daily" />
          <Tile label="Daily WAPE, naive" value={pct(all('naive')?.daily_wape)} sub="repeat last value" />
          <Tile label="Daily bias, model" value={pct(all('model')?.bias)} sub="negative = forecast below actual" tone="warning" />
        </Grid>
        <Grid cols={2}>
          <Card title="WAPE by horizon window" tags={<Tag kind="Backtest" />}><Chart label="Backtest WAPE at 90, 180 and 365 days" option={opt} height={240} />
            <Note>WAPE over the first 90, 180 and 365 days of 2025. Model beats naive and seasonal naive at all three.</Note></Card>
          <Card title="P10-P90 band coverage" tags={<Tag kind="Backtest" />}>
            {cov && <DataTable name="band-coverage" hideExport={false} rowKey={(r) => r.k} rows={[
              { k: 'Context Flow native band', v: cov.native_p10_p90_coverage.all }, { k: 'Recalibrated, in sample', v: cov.recalibrated_p10_p90_coverage_insample.all }, { k: 'Recalibrated, out of sample (H2 from H1)', v: cov.recalibrated_p10_p90_coverage_out_of_sample_H2_from_H1.all }]}
              cols={[{ key: 'k', header: 'Band', value: (r) => r.k }, { key: 'v', header: 'Coverage', num: true, value: (r) => r.v, render: (r) => pct(r.v) }]} />}
            <Note>Target 75-85%. The native band covered 97.9% (too wide) so it was rebuilt from residuals; in sample 80.0%, but out of sample 72.5% is below target, so the band is not validated.</Note></Card>
        </Grid>
        <Card title="Method comparison" tags={<Tag kind="Backtest" />} actions={<select className="field !w-56" aria-label="Breakdown" value={lvl} onChange={(e) => setLvl(e.target.value)}>{LEVELS.map((l) => <option key={l.k} value={l.k}>{l.t}</option>)}</select>}>
          <DataTable name={`backtest-${lvl}`} rowKey={(k) => k} rows={keys} limit={60} cols={[
            { key: 'k', header: label(LEVELS.find((l) => l.k === lvl)?.t), value: (k) => k },
            ...METHODS.map((mm) => ({ key: mm, header: `${MNAME[mm]} WAPE`, num: true, value: (k: string) => val(lvl, k, mm)?.daily_wape ?? null, render: (k: string) => { const best = Math.min(...METHODS.map((x) => val(lvl, k, x)?.daily_wape ?? Infinity)), v = val(lvl, k, mm)?.daily_wape; return <span className={v === best ? 'font-semibold text-success' : ''}>{pct(v)}</span> } })),
            { key: 'b', header: 'Model bias', num: true, value: (k) => val(lvl, k, 'model')?.bias ?? null, render: (k) => pct(val(lvl, k, 'model')?.bias) }]} />
          <Note>Green = lowest WAPE in the row. WAPE of Z-class items is high because demand is spiky; seasonal naive wins there. Fallback by type: the model won steady, variable and declining, so no baseline replaced it; no series classified as intermittent in training. Ratios are never averaged across units.</Note>
        </Card>
        <Card title="Oct-Dec 2025 correction replay" tags={<><Tag kind="Backtest" /><Badge>Prior data only</Badge></>}>
          {adj.status === 'loading' ? <Skeleton /> : <>
            <Grid cols={3}><Tile label="Series corrected" value={`${corrected.length} of ${replay.length}`} sub="series-months deviating more than 20%" />
              <Tile label="WAPE original to adjusted" value={`${pct(pooled.o)} to ${pct(pooled.a)}`} sub="Oct-Dec pooled, quantity-weighted across series (same method as the T2 metrics)" />
              <Tile label="Gain (INR)" value={inr(gain)} full={gain} sub="absolute-error reduction x unit cost" /></Grid>
            <DataTable name="oct-dec-replay-by-month" rowKey={(r) => r.mo} rows={byMonth} cols={[{ key: 'm', header: 'Month', value: (r) => r.mo }, { key: 's', header: 'Series', num: true, value: (r) => r.series }, { key: 'c', header: 'Corrected', num: true, value: (r) => r.corrected },
              { key: 'o', header: 'WAPE original', num: true, value: (r) => r.o, render: (r) => pct(r.o) }, { key: 'a', header: 'WAPE adjusted', num: true, value: (r) => r.a, render: (r) => pct(r.a) }]} />
            <h3 className="mt-4 mb-2">Corrected series</h3>
            <DataTable name="oct-dec-replay-corrected" rowKey={(r) => r.material_id + r.month} rows={corrected} cols={[
              { key: 'm', header: 'Month', value: (r) => r.month }, { key: 'i', header: 'Material', value: (r) => r.material_id }, { key: 'u', header: 'UoM', value: (r) => r.uom },
              { key: 'o', header: 'Original', num: true, value: (r) => Math.round(r.original_qty), render: (r) => num(r.original_qty) }, { key: 'a', header: 'Actual', num: true, value: (r) => r.actual_qty, render: (r) => num(r.actual_qty) },
              { key: 'd', header: 'Deviation', num: true, value: (r) => r.deviation, render: (r) => pct(r.deviation) }, { key: 'j', header: 'Adjusted', num: true, value: (r) => Math.round(r.adjusted_qty), render: (r) => num(r.adjusted_qty) },
              { key: 'g', header: 'Gain (qty)', num: true, value: (r) => r.gain_qty, render: (r) => num(r.gain_qty) }]} />
            <Note>Rule: a month deviating more than 20% from actual scales the next month by actual / original (capped 0.5-2.0*), using data up to that month only. Rerunnable with scripts/t2_backtest.py.</Note></>}
        </Card>
      </>)}
    </Page>
  )
}
