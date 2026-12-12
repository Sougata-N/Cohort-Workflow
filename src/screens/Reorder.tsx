import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Reorder as Src } from '../data/types'
import { prSuggestions } from '../data/reorderRules'
import { newDraft, useWorkflow } from '../data/workflow'
import { inr, num } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'
import { PrBoard } from '../components/PrBoard'
import { useToast } from '../components/Toast'

export default function Reorder() {
  const { scoped, pipeline, asOf, filters } = useData()
  const src = useTable<Src>('reorder.json')
  const wf = useWorkflow()
  const { toast, node } = useToast()
  const rows = useMemo(() => prSuggestions(scoped, pipeline, src.data ?? [], asOf).filter((r) => !filters.prt || r.prType === filters.prt), [scoped, pipeline, src.data, asOf, filters.prt])
  const now = rows.filter((r) => r.raiseNow)
  const covered = rows.filter((r) => r.covered)
  const inFlow = (id: string) => !!wf.store[id]
  return (
    <Page title="Reorder and requisition workflow" subtitle="Purchase requisition suggestions for Active, non-overstock materials. Rule: the date when stock plus open POs reaches the reorder point; quantity up to max stock, at least the minimum order quantity, rounded to the order multiple.">
      <FilterBar />
      <Grid cols={4}>
        <Tile label="Suggested requisitions" value={String(rows.length)} sub="Active, not overstock" />
        <Tile label="Raise now" value={String(now.length)} tone={now.length ? 'danger' : undefined} sub="stock + pipeline at or below ROP" />
        <Tile label="Below ROP, covered by pipeline" value={String(covered.length)} sub="open POs lift the position above ROP" tone="success" />
        <Tile label="Suggested value" value={inr(rows.reduce((s, r) => s + r.value, 0))} full={rows.reduce((s, r) => s + r.value, 0)} sub="quantity x unit cost" />
      </Grid>
      {src.status === 'loading' ? <Skeleton rows={6} /> : src.error ? <ErrorState error={src.error} retry={src.retry} /> : (
        <Card title="Requisition suggestions" tags={<><Tag kind="Rule" /><Badge>PR type: shutdown materials ZSPR, others ZSTD*</Badge></>}>
          <DataTable name="pr-suggestions" rowKey={(r) => r.m.material_id} rows={rows} limit={50} cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'd', header: 'Description', value: (r) => r.m.material_description },
            { key: 'a', header: 'Action', value: (r) => (r.raiseNow ? `Raise now (${r.daysOverdue} d overdue)` : `Raise on ${r.prDate}`), render: (r) => r.raiseNow ? <Badge tone="danger">Raise now, {r.daysOverdue} d overdue</Badge> : <span>{r.prDate}</span> },
            { key: 'cv', header: 'Pipeline', value: (r) => (r.covered ? 'Covered' : ''), render: (r) => (r.covered ? <Badge tone="success" title="Available is at or below ROP but open POs lift stock + pipeline above it">Pipeline-covered below ROP</Badge> : '') },
            { key: 'p', header: 'Position', num: true, value: (r) => r.position, render: (r) => num(r.position) }, { key: 'rop', header: 'ROP', num: true, value: (r) => r.rop, render: (r) => num(r.rop) },
            { key: 'q', header: 'Order qty', num: true, value: (r) => r.qty, render: (r) => `${num(r.qty)} ${r.m.uom}` },
            { key: 'mo', header: 'MOQ / multiple', value: (r) => `${r.m.min_order_qty ?? ''} / ${r.m.order_multiple ?? ''}` },
            { key: 'v', header: 'Value (INR)', num: true, value: (r) => r.value, render: (r) => <span title={String(r.value)}>{inr(r.value)}</span> },
            { key: 'pt', header: 'PR type', value: (r) => r.prType }, { key: 'sd', header: 'Shutdown', value: (r) => (r.m.shutdown_material_flag === 'Y' ? (r.shutdown ?? 'Shutdown material') : '') },
            { key: 'sp', header: 'Source PR date', value: (r) => r.source?.recommended_pr_date ?? '' },
            { key: 'w', header: 'Workflow', value: (r) => (inFlow(r.m.material_id) ? 'In workflow' : ''), render: (r) => inFlow(r.m.material_id) ? <Badge tone="sim">{wf.store[r.m.material_id].stage}</Badge> :
              <button className="btn btn-sm" disabled={r.qty <= 0} onClick={() => { wf.upsert(newDraft({ id: r.m.material_id, material_id: r.m.material_id, uom: r.m.uom, qty: r.qty, value_inr: r.value, pr_date: r.prDate, pr_type: r.prType })); toast(`${r.m.material_id} added as Suggested (simulated)`) }}>Add to workflow</button> },
          ]} />
          <Note>Position = available + open PO quantity. Raise now: position at or below the reorder point at the as-of date; days overdue = days of average 2025 demand the position is below ROP. The source recommendation date is shown for comparison; rules decide. Overstock and non-active materials get no suggestion. Variance and cost figures are in INR.</Note>
        </Card>)}
      <Card title="Requisition workflow" tags={<Badge tone="sim">Simulated - not connected</Badge>}>
        <PrBoard store={wf.store} upsert={wf.upsert} reset={wf.reset} toast={toast} />
      </Card>
      {node}
    </Page>
  )
}
