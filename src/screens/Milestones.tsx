import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { AdjRow, Requirement } from '../data/types'
import { num, pct } from '../data/format'
import { Page, Card, Badge, Tag, Skeleton, ErrorState, Note, Grid, Tile } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { Chart, axisStyle } from '../components/Chart'

// Milestone dates are assumed* (HZL to confirm): POC = the three months replayed (Oct-Dec 2025); integration follows for one month; then four quarters.
const MILESTONES = [
  { id: 'POC', name: 'Proof of concept, 3 months', from: '2025-10', to: '2025-12', state: 'Backtest replay done; predicted vs actual shown below', basis: 'Backtest' },
  { id: 'INT', name: 'Integration, 1 month', from: '2026-01', to: '2026-01', state: 'Planned, not built: HZL environment is Simulated - not connected', basis: 'Plan' },
  { id: 'Q1', name: 'Quarter 1', from: '2026-01', to: '2026-03', state: 'Prediction only: no 2026 actuals at the as-of date', basis: 'Prediction' },
  { id: 'Q2', name: 'Quarter 2', from: '2026-04', to: '2026-06', state: 'Prediction only', basis: 'Prediction' },
  { id: 'Q3', name: 'Quarter 3', from: '2026-07', to: '2026-09', state: 'Prediction only', basis: 'Prediction' },
  { id: 'Q4', name: 'Quarter 4', from: '2026-10', to: '2026-12', state: 'Prediction only', basis: 'Prediction' },
  { id: 'Y1', name: 'Year 1', from: '2026-01', to: '2026-12', state: 'Prediction only', basis: 'Prediction' },
]
const ALL = [...['2025-10', '2025-11', '2025-12'], ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)]

export default function Milestones() {
  const { ids, scoped } = useData()
  const a = useTable<AdjRow>('forecast_adjustment.json')
  const r = useTable<Requirement>('requirement_forecast.json')
  const uoms = [...new Set(scoped.map((m) => m.uom))].sort()
  const u = uoms.includes('EA') ? 'EA' : uoms[0] ?? 'EA'
  const cum = useMemo(() => {
    const rows = (a.data ?? []).filter((x) => ids.has(x.material_id) && x.uom === u)
    let p = 0, act = 0, adj = 0
    return ALL.map((mo) => {
      const rs = rows.filter((x) => x.month === mo && (mo < '2026-01' ? x.period_kind === 'replay_2025' : x.period_kind === 'forecast_2026'))
      p += rs.reduce((s, x) => s + x.original_qty, 0); adj += rs.reduce((s, x) => s + x.adjusted_qty, 0)
      const hasAct = mo < '2026-01' && rs.length > 0
      if (hasAct) act += rs.reduce((s, x) => s + (x.actual_qty ?? 0), 0)
      return { mo, pred: p, adj, act: hasAct ? act : null }
    })
  }, [a.data, ids, u])
  const poc = cum.find((c) => c.mo === '2025-12')
  const acc = poc && poc.act ? 1 - Math.abs(poc.adj - poc.act) / poc.act : null
  const opt = useMemo(() => (c: { muted: string; grid: string; colors: string[] }) => ({
    grid: { left: 64, right: 16, top: 36, bottom: 28 }, tooltip: { trigger: 'axis' }, legend: { top: 0, textStyle: { color: c.muted } },
    xAxis: { type: 'category', data: cum.map((x) => x.mo), ...axisStyle(c) }, yAxis: { type: 'value', ...axisStyle(c), name: u, nameTextStyle: { color: c.muted } },
    series: [{ name: 'Predicted (original)', type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: cum.map((x) => x.pred) }, { name: 'Predicted (adjusted)', type: 'line', showSymbol: false, data: cum.map((x) => x.adj) },
      { name: 'Actual', type: 'line', showSymbol: true, data: cum.map((x) => x.act), connectNulls: false }],
  }), [cum, u])
  const quarter = (from: string, to: string) => { const rs = (r.data ?? []).filter((x) => ids.has(x.material_id)); void rs; return cum.filter((c) => c.mo >= from && c.mo <= to) }
  return (
    <Page title="Milestones" subtitle="Proof of concept (3 months), integration (1 month), quarters 1-4 and year 1, with cumulative predicted against actual consumption. Milestone dates are assumed*, HZL to confirm. Actuals exist only up to the as-of date.">
      <FilterBar ignored={['prt', 'fy']} />
      {a.status === 'loading' ? <Skeleton rows={6} /> : a.error ? <ErrorState error={a.error} retry={a.retry} /> : (<>
        <Grid cols={3}>
          <Tile label="POC cumulative actual (Oct-Dec 2025)" value={poc?.act != null ? `${num(poc.act)} ${u}` : '-'} sub="net consumption, scope and unit shown" />
          <Tile label="POC cumulative adjusted prediction" value={poc ? `${num(poc.adj)} ${u}` : '-'} sub="replay, prior data only" />
          <Tile label="Cumulative accuracy at end of POC" value={acc != null ? pct(acc) : '-'} sub="1 - |predicted - actual| / actual, cumulative (backtest)" />
        </Grid>
        <Card title={`Cumulative predicted vs actual (${u})`} tags={<><Tag kind="Backtest" /><Tag kind="Prediction" /></>}>
          <Chart label="Cumulative predicted versus actual consumption" option={opt} height={300} />
          <Note>Oct-Dec 2025 is a backtest replay: predicted from data up to the prior month, against the actual. 2026 lines are predictions; the actual line stops at the as-of date and fills in as data is refreshed. Unit: {u}; other units are not added in.</Note>
        </Card>
        <Card title="Milestone plan">
          <DataTable name="milestones" rowKey={(m) => m.id} rows={MILESTONES} cols={[
            { key: 'n', header: 'Milestone', value: (m) => m.name }, { key: 'f', header: 'From*', value: (m) => m.from }, { key: 't', header: 'To*', value: (m) => m.to },
            { key: 'b', header: 'Basis', value: (m) => m.basis, render: (m) => <Badge tone={m.basis === 'Backtest' ? 'warning' : m.basis === 'Plan' ? 'sim' : 'accent'}>{m.basis}</Badge> },
            { key: 'p', header: `Predicted, cumulative end (${u})`, num: true, value: (m) => quarter(m.from, m.to).at(-1)?.adj ?? null, render: (m) => num(quarter(m.from, m.to).at(-1)?.adj) },
            { key: 'a', header: `Actual, cumulative end (${u})`, num: true, value: (m) => quarter(m.from, m.to).at(-1)?.act ?? null, render: (m) => (quarter(m.from, m.to).at(-1)?.act == null ? 'not yet' : num(quarter(m.from, m.to).at(-1)?.act)) },
            { key: 's', header: 'Status', value: (m) => m.state }]} />
          <Note>Cumulative values run from 1 Oct 2025 and include earlier milestones. Integration with the HZL environment is a plan: see docs/OPERATIONS.md.</Note>
        </Card></>)}
    </Page>
  )
}
