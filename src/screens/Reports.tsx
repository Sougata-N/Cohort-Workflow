import { useMemo, useState } from 'react'
import { Printer, Download } from 'lucide-react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Requirement, MetricRow } from '../data/types'
import { bandSummary, statusSummary, belowRop, excessValue, sumBy, BAND_NAME } from '../data/inventory'
import { prSuggestions } from '../data/reorderRules'
import { downloadCsv } from '../data/csv'
import { inr, num, label, pct } from '../data/format'
import { Page, Card, Badge, Note, Skeleton } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { AsOfStrip } from '../components/Shell'

const PROCESSES = ['summary', 'stock', 'idle', 'reorder', 'forecast', 'requirements'] as const
type P = (typeof PROCESSES)[number]
const TITLE: Record<P, string> = { summary: 'Overall summary', stock: 'Stock position', idle: 'Idle and obsolete', reorder: 'Reorder and requisitions', forecast: 'Forecast and backtest', requirements: 'Requirement forecast' }

/** One printable report per process plus an overall summary. Print uses the browser (Save as PDF); CSV exports the same rows. */
export default function Reports() {
  const { scoped, pipeline, asOf, filters, manifest } = useData()
  const rq = useTable<Requirement>('requirement_forecast.json'), me = useTable<MetricRow>('forecast_metrics.json')
  const src = useTable<never>('reorder.json')
  const [p, setP] = useState<P>('summary')
  const ids = useMemo(() => new Set(scoped.map((m) => m.material_id)), [scoped])
  const rop = useMemo(() => belowRop(scoped, pipeline), [scoped, pipeline])
  const bands = bandSummary(scoped), status = statusSummary(scoped)
  const prs = useMemo(() => prSuggestions(scoped, pipeline, [], asOf), [scoped, pipeline, asOf])
  const req = (rq.data ?? []).filter((r) => ids.has(r.material_id))
  const h = (l: string) => req.filter((r) => r.horizon_label === l)
  const total = sumBy(scoped, (m) => m.inventory_value_inr)
  const model = me.data?.find((m) => m.level === 'all' && m.method === 'model'), sn = me.data?.find((m) => m.level === 'all' && m.method === 'seasonal_naive'), nv = me.data?.find((m) => m.level === 'all' && m.method === 'naive')
  const filt = Object.entries(filters).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'

  const sections: Record<P, { lines: [string, string][]; head: string[]; rows: (string | number)[][] }> = {
    summary: { lines: [['Gross inventory value', inr(total)], ['Stocked materials', String(scoped.length)], ['Slow + non moving + obsolete', inr(bands.filter((b) => b.band !== 'ACTIVE').reduce((s, b) => s + b.value, 0))], ['Excess (overstock only)', inr(excessValue(scoped))],
      ['At or below ROP', `${rop.length} (${rop.filter((r) => r.covered).length} covered by pipeline)`], ['PR suggestions / raise now', `${prs.length} / ${prs.filter((x) => x.raiseNow).length}`],
      ['Net requirement to 31 Dec 2026 (projection)', inr(sumBy(h('31 Dec 2026'), (r) => r.net_requirement_inr))], ['Backtest daily WAPE: model / seasonal naive / naive', `${pct(model?.daily_wape)} / ${pct(sn?.daily_wape)} / ${pct(nv?.daily_wape)}`]],
      head: ['Measure', 'Value'], rows: [['Gross inventory value INR', Math.round(total)], ['Stocked materials', scoped.length], ['Below ROP', rop.length], ['PR suggestions', prs.length]] },
    stock: { lines: status.map((s) => [label(s.status), `${s.count} materials, ${inr(s.value)}`] as [string, string]), head: ['Status', 'Materials', 'Value INR'], rows: status.map((s) => [s.status, s.count, Math.round(s.value)]) },
    idle: { lines: bands.map((b) => [BAND_NAME[b.band], `${b.count} materials, ${inr(b.value)}`] as [string, string]), head: ['Band', 'Materials', 'Value INR'], rows: bands.map((b) => [b.band, b.count, Math.round(b.value)]) },
    reorder: { lines: [['Raise now', String(prs.filter((x) => x.raiseNow).length)], ['Suggested value', inr(sumBy(prs, (x) => x.value))], ['Pipeline-covered below ROP', String(rop.filter((r) => r.covered).length)]],
      head: ['Material', 'UoM', 'PR date', 'Raise now', 'Qty', 'Value INR', 'PR type'], rows: prs.map((x) => [x.m.material_id, x.m.uom, x.prDate, x.raiseNow ? 'Y' : 'N', x.qty, Math.round(x.value), x.prType]) },
    forecast: { lines: [['Daily WAPE, model (backtest 2025)', pct(model?.daily_wape)], ['Daily WAPE, seasonal naive', pct(sn?.daily_wape)], ['Daily WAPE, naive', pct(nv?.daily_wape)], ['Model bias', pct(model?.bias)]], head: ['Level', 'Key', 'Method', 'Daily WAPE', 'Bias'], rows: (me.data ?? []).filter((m) => m.level === 'demand_type').map((m) => [m.level, m.key, m.method, m.daily_wape, m.bias ?? '']) },
    requirements: { lines: ['31 Mar 2026', '30 Jun 2026', '31 Dec 2026'].map((l) => [`Net requirement to ${l}`, inr(sumBy(h(l), (r) => r.net_requirement_inr))] as [string, string]), head: ['Material', 'UoM', 'Horizon', 'Gross qty', 'Net qty', 'Net INR', 'PR date'], rows: req.map((r) => [r.material_id, r.uom, r.horizon_label, Math.round(r.gross_requirement_qty), Math.round(r.net_requirement_qty), Math.round(r.net_requirement_inr), r.pr_date ?? '']) },
  }
  const cur = sections[p]
  if (rq.status === 'loading' || me.status === 'loading' || src.status === 'loading') return <Skeleton rows={6} />
  return (
    <Page title="Reports" subtitle="A printable report per process and an overall summary. Use Print to save as PDF; CSV exports the rows behind the report.">
      <FilterBar />
      <div className="flex gap-2 flex-wrap no-print" role="tablist" aria-label="Report">{PROCESSES.map((x) => <button key={x} role="tab" aria-selected={p === x} className="tab" onClick={() => setP(x)}>{TITLE[x]}</button>)}</div>
      <Card title={TITLE[p]} actions={<><button className="btn" onClick={() => downloadCsv(`report-${p}`, cur.head, cur.rows)}><Download size={14} aria-hidden />CSV</button><button className="btn btn-primary" onClick={() => window.print()}><Printer size={14} aria-hidden />Print</button></>}>
        <div className="grid gap-3" data-testid="report">
          <div className="print-only"><h1>HZL AI inventory control - {TITLE[p]}</h1></div>
          <AsOfStrip />
          <p className="caption">Plant HZL_DEMO_01, ZSPR and ZSPN. Filters: {filt}. {manifest.data_label}. Forecast and requirement figures are predictions; backtests are labelled. Push, mail and HZL environment: Simulated - not connected.</p>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2">{cur.lines.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line py-1"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>)}</dl>
          {p !== 'summary' && <p className="caption">{cur.rows.length} row(s) in the CSV. Quantities are per unit of measure and not added across units ({num(0)} rows hidden in print).</p>}
          <Badge tone="sim">Simulated demo data</Badge>
        </div>
        <Note>Prepared from public/data/ as of {asOf}. Not actual company performance.</Note>
      </Card>
    </Page>
  )
}
