import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Kpi, PurchaseReq, MetricRow, ObsoleteRow } from '../data/types'
import { kpiSeries, fiscalYear } from '../data/series'
import { priorFy } from '../data/kpis'
import { adviseRequisitions, savingsByFy } from '../data/savings'
import { HOLDING_RATE } from '../data/insights'
import { inr, num, pct } from '../data/format'
import { Page, Card, Tag, Badge, Skeleton, ErrorState, Note } from '../components/ui'
import { DataTable } from '../components/DataTable'

interface Row { item: string; baseline: string; now: string; change: string; basis: string; tone: 'success' | 'danger' | '' }
const cr = (v: number) => inr(v)

export default function NowVsBaseline() {
  const { materials, asOf } = useData()
  const k = useTable<Kpi>('kpis.json'), pr = useTable<PurchaseReq>('purchase_requisitions.json'), me = useTable<MetricRow>('forecast_metrics.json'), ob = useTable<ObsoleteRow>('obsolete_since.json')
  const all = [k, pr, me, ob], err = all.find((x) => x.error), ready = all.every((x) => x.status === 'ready')
  const rows = useMemo<Row[]>(() => {
    if (!ready) return []
    const now = fiscalYear(asOf), base = priorFy(now), out: Row[] = []
    const low = (code: string, name: string) => {
      const s = kpiSeries(k.data!, code), prior = s.filter((r) => r.fiscal_year === base), last = s.at(-1)
      if (!prior.length || !last) return
      const b = Math.min(...prior.map((r) => r.kpi_value)), c = last.kpi_value / b - 1
      out.push({ item: name, baseline: cr(b), now: cr(last.kpi_value), change: `${(c * 100).toFixed(1)}%`, basis: `Lowest ${base} month-end vs ${last.posting_month}`, tone: c <= 0 ? 'success' : 'danger' })
    }
    low('GROSS_INVENTORY_VALUE_INR', 'Gross inventory value'); low('SLOW_MOVING_VALUE_INR', 'Slow-moving value'); low('NON_MOVING_VALUE_INR', 'Non-moving value'); low('OBSOLETE_VALUE_INR', 'Obsolete value')
    const so = kpiSeries(k.data!, 'STOCKOUT_LINES'), sp = so.filter((r) => r.fiscal_year === base), sl = so.at(-1)
    if (sp.length && sl) out.push({ item: 'Stock-out lines (month-end)', baseline: `${num(Math.max(...sp.map((r) => r.kpi_value)))} (highest ${base} month-end)`, now: num(sl.kpi_value), change: `${sl.kpi_value - Math.max(...sp.map((r) => r.kpi_value))} lines`, basis: `${sl.posting_month}`, tone: sl.kpi_value <= Math.max(...sp.map((r) => r.kpi_value)) ? 'success' : 'danger' })
    const dh = kpiSeries(k.data!, 'DAYS_ON_HAND'), dp = dh.filter((r) => r.fiscal_year === base), dl = dh.at(-1)
    if (dp.length && dl) { const a = dp.reduce((s, r) => s + r.kpi_value, 0) / dp.length; out.push({ item: 'Days on hand (NOM)*', baseline: `${a.toFixed(1)} d (${base} average month)`, now: `${dl.kpi_value.toFixed(1)} d`, change: `${(dl.kpi_value - a).toFixed(1)} d`, basis: `${dl.posting_month}`, tone: dl.kpi_value <= a ? 'success' : 'danger' }) }
    const adv = adviseRequisitions(pr.data!, materials.filter((m) => m.in_totals)), sn = savingsByFy(adv, now), sb = savingsByFy(adv, base)
    out.push({ item: 'Share of PRs within 10% of advised quantity*', baseline: `${pct(sb.perAdvice)} (${base})`, now: `${pct(sn.perAdvice)} (${now}, to date)`, change: `${((sn.perAdvice - sb.perAdvice) * 100).toFixed(1)} points`, basis: 'Rule advice, not adoption of a recommendation', tone: sn.perAdvice >= sb.perAdvice ? 'success' : 'danger' })
    const w = me.data!.find((m) => m.level === 'all' && m.method === 'model')
    if (w) out.push({ item: 'Forecast accuracy (1 - WAPE), daily', baseline: 'N/A', now: pct(1 - w.daily_wape), change: '-', basis: '2025 backtest, trained on 2022-2024', tone: '' })
    out.push({ item: 'Working capital held in inventory', baseline: cr(Math.min(...kpiSeries(k.data!, 'GROSS_INVENTORY_VALUE_INR').filter((r) => r.fiscal_year === base).map((r) => r.kpi_value))), now: cr(kpiSeries(k.data!, 'GROSS_INVENTORY_VALUE_INR').at(-1)!.kpi_value), change: `holding ${HOLDING_RATE * 100}% a year* on the change: ${cr(Math.abs((kpiSeries(k.data!, 'GROSS_INVENTORY_VALUE_INR').at(-1)!.kpi_value - Math.min(...kpiSeries(k.data!, 'GROSS_INVENTORY_VALUE_INR').filter((r) => r.fiscal_year === base).map((r) => r.kpi_value))) * HOLDING_RATE))}`, basis: 'Gross inventory value is the working capital tied up', tone: '' })
    return out
  }, [ready, k.data, pr.data, me.data, materials, asOf])
  return (
    <Page title="Now vs baseline" subtitle={`Where each measure stands at ${asOf} against its baseline, the lowest or average month of the prior fiscal year.`}>
      {!ready && !err ? <Skeleton rows={6} /> : err ? <ErrorState error={err.error!} retry={err.retry} /> : (
        <Card title="Inventory, stock-outs, advice, accuracy, working capital, SM / NM / obsolete" tags={<><Tag kind="Rule" /><Badge>Simulated data</Badge></>}>
          <DataTable name="now-vs-baseline" rowKey={(r) => r.item} rows={rows} limit={20} cols={[
            { key: 'i', header: 'Measure', value: (r) => r.item }, { key: 'b', header: 'Baseline', value: (r) => r.baseline }, { key: 'n', header: 'Now', value: (r) => r.now },
            { key: 'c', header: 'Change', value: (r) => r.change, render: (r) => <Badge tone={r.tone}>{r.change}</Badge> }, { key: 'x', header: 'Basis', value: (r) => r.basis }]} />
          <Note>Share of requisitions per advice is the rule-based advised quantity (see Savings), not a count of advice that people accepted: the data holds no record of adoption. Percentages sit beside INR values. Not realised savings.</Note>
        </Card>)}
    </Page>
  )
}
