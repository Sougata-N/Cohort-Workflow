import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import { mrpEligibility } from '../data/insights'
import { num } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

interface Day { date: string; material_id: string; uom: string; net_consumption: number }
const monthsBack = (asOf: string, from: number, n: number) => {
  const t = Number(asOf.slice(0, 4)) * 12 + Number(asOf.slice(5, 7)) - 1 - from
  return Array.from({ length: n }, (_, i) => { const x = t - (n - 1 - i); return `${Math.floor(x / 12)}-${String((x % 12) + 1).padStart(2, '0')}` })
}

export default function Mrp() {
  const { scoped, asOf } = useData()
  const d = useTable<Day>('consumption_daily.json')
  const last = useMemo(() => monthsBack(asOf, 0, 12), [asOf]), prev = useMemo(() => monthsBack(asOf, 12, 12), [asOf])
  const rows = useMemo(() => {
    if (!d.data) return []
    const ids = new Set(scoped.map((m) => m.material_id)), monthly = new Map<string, Map<string, number>>()
    for (const r of d.data) {
      if (!ids.has(r.material_id)) continue
      const mo = r.date.slice(0, 7), row = monthly.get(r.material_id) ?? new Map<string, number>()
      row.set(mo, (row.get(mo) ?? 0) + r.net_consumption); monthly.set(r.material_id, row)
    }
    return mrpEligibility(monthly, scoped, last, prev)
  }, [d.data, scoped, last, prev])
  const elig = rows.filter((r) => r.eligible)
  return (
    <Page title="MRP eligibility" subtitle={`A material is MRP eligible when it was used in at least 9 of the last 12 months (${last[0]} to ${last[11]}) and is Active; otherwise it stays on manual planning.`}>
      <FilterBar />
      {d.status === 'loading' ? <Skeleton rows={6} /> : d.error ? <ErrorState error={d.error} retry={d.retry} /> : (<>
        <Grid cols={3}>
          <Tile label="MRP eligible" value={String(elig.length)} tone="success" sub={`of ${rows.length} materials in scope`} />
          <Tile label="Manual planning" value={String(rows.length - elig.length)} sub="used in fewer than 9 months, or not Active" />
          <Tile label="Rising use" value={String(rows.filter((r) => r.trend === 'rising').length)} sub="last 12 months above the 12 before, by more than 10%" />
        </Grid>
        <Card title="Eligibility by material" tags={<><Tag kind="Rule" /><Badge>Assumed* threshold 9 of 12</Badge></>}>
          <DataTable name="mrp-eligibility" rowKey={(r) => r.m.material_id} rows={rows} limit={50} cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'd', header: 'Description', value: (r) => r.m.material_description },
            { key: 'e', header: 'Planning', value: (r) => (r.eligible ? 'MRP' : 'Manual'), render: (r) => <Badge tone={r.eligible ? 'success' : ''}>{r.eligible ? 'MRP eligible' : 'Manual'}</Badge> },
            { key: 'u', header: 'Months used (of 12)', num: true, value: (r) => r.used },
            { key: 'b', header: 'Band (rule)', value: (r) => r.m.idle_band_rule },
            { key: 'q', header: 'Last 12 months', num: true, value: (r) => r.last, render: (r) => `${num(r.last)} ${r.m.uom}` },
            { key: 'p', header: 'Prior 12 months', num: true, value: (r) => r.prev, render: (r) => `${num(r.prev)} ${r.m.uom}` },
            { key: 't', header: 'Trend', value: (r) => r.trend },
          ]} />
          <Note>Used = net consumption (261 minus 262) above 0 in the month. Trend compares the last 12 months with the 12 before, in the material's own unit; quantities in different units are never added. Rule-based.</Note>
        </Card>
      </>)}
    </Page>
  )
}
