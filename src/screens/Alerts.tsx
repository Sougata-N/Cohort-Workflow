import { useMemo, useState } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Requirement, OpenPo } from '../data/types'
import { buildAlerts, type Severity } from '../data/alerts'
import { Page, Card, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

export const sevTone = (s: Severity) => (s === 'critical' ? 'danger' : s === 'high' ? 'warning' : s === 'medium' ? 'info' : '')

export default function Alerts() {
  const { scoped } = useData()
  const rq = useTable<Requirement>('requirement_forecast.json')
  const po = useTable<OpenPo>('open_pos.json')
  const [sev, setSev] = useState('')
  const all = useMemo(() => buildAlerts(scoped, rq.data ?? [], po.data ?? []), [scoped, rq.data, po.data])
  const rows = all.filter((a) => !sev || a.severity === sev)
  const count = (s: Severity) => all.filter((a) => a.severity === s).length
  return (
    <Page title="Alerts" subtitle="Alerts built from rule results and from the forecast. Each has a severity, an owner, an action and a source: Rule (a fact against a threshold) or Prediction (from the forecast).">
      <FilterBar ignored={['prt', 'fy']} />
      {rq.status === 'loading' || po.status === 'loading' ? <Skeleton rows={6} /> : rq.error || po.error ? <ErrorState error={String(rq.error ?? po.error)} retry={rq.retry} /> : (<>
        <Grid cols={4}>
          <Tile label="Critical" value={String(count('critical'))} tone="danger" sub="act today" /><Tile label="High" value={String(count('high'))} tone="warning" sub="act this week" />
          <Tile label="Medium" value={String(count('medium'))} sub="review" /><Tile label="Info" value={String(count('info'))} sub="decision needed" />
        </Grid>
        <Card title="Alert list" actions={<select className="field !w-40" aria-label="Severity" value={sev} onChange={(e) => setSev(e.target.value)}><option value="">All severities</option>{['critical', 'high', 'medium', 'info'].map((s) => <option key={s}>{s}</option>)}</select>}>
          <DataTable name="alerts" rowKey={(a) => a.id} rows={rows} limit={60} cols={[
            { key: 's', header: 'Severity', value: (a) => a.severity, render: (a) => <Badge tone={sevTone(a.severity)}>{a.severity}</Badge> },
            { key: 'k', header: 'Type', value: (a) => a.kind }, { key: 'src', header: 'Source', value: (a) => a.source, render: (a) => <Badge tone={a.source === 'Rule' ? 'info' : 'accent'}>{a.source}</Badge> },
            { key: 't', header: 'Alert', value: (a) => a.title }, { key: 'd', header: 'Detail', value: (a) => a.detail }, { key: 'o', header: 'Owner', value: (a) => a.owner }, { key: 'a', header: 'Action', value: (a) => a.action }]} />
          <Note>Alert types: understock, critical shortage, overstock, slow moving, non moving, obsolete, forecast shortfall, PR timing and overdue PO. Predicted slow/non moving transitions and excess-on-order alerts are not built (see Plan). Open the Notifications screen for push and email previews by role.</Note>
        </Card></>)}
    </Page>
  )
}
