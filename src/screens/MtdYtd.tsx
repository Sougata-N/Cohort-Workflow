import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import { num } from '../data/format'
import { Page, Grid, Card, Tag, Badge, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

interface Day { date: string; material_id: string; uom: string; net_consumption: number }
const UOMS = ['EA', 'SET', 'L']

/** Net consumption (261 minus 262) for month-to-date, calendar year-to-date and fiscal year-to-date, per unit of measure. */
export default function MtdYtd() {
  const { ids, asOf, scoped } = useData()
  const d = useTable<Day>('consumption_daily.json')
  const y = Number(asOf.slice(0, 4)), mo = asOf.slice(5, 7)
  const fyStart = Number(mo) >= 4 ? `${y}-04-01` : `${y - 1}-04-01`
  const periods = useMemo(() => {
    const prevYear = (s: string) => `${Number(s.slice(0, 4)) - 1}${s.slice(4)}`
    const P = [
      { k: 'MTD', from: `${y}-${mo}-01`, to: asOf }, { k: 'YTD (calendar)', from: `${y}-01-01`, to: asOf }, { k: 'FYTD (Apr-Mar)', from: fyStart, to: asOf },
    ]
    return P.flatMap((p) => [p, { k: `${p.k}, prior year`, from: prevYear(p.from), to: prevYear(p.to) }])
  }, [asOf, y, mo, fyStart])
  const rows = useMemo(() => {
    if (!d.data) return []
    const acc = new Map<string, number>()
    for (const r of d.data) {
      if (!ids.has(r.material_id)) continue
      for (const p of periods) if (r.date >= p.from && r.date <= p.to) acc.set(`${p.k}|${r.uom}`, (acc.get(`${p.k}|${r.uom}`) ?? 0) + r.net_consumption)
    }
    return periods.map((p) => ({ ...p, q: Object.fromEntries(UOMS.map((u) => [u, acc.get(`${p.k}|${u}`) ?? 0])) as Record<string, number> }))
  }, [d.data, ids, periods])
  const uomPresent = UOMS.filter((u) => scoped.some((m) => m.uom === u))
  const cur = rows.filter((r) => !r.k.includes('prior'))
  return (
    <Page title="MTD / YTD consumption" subtitle="Net consumption (movement 261 minus 262), shown per unit of measure. Units are never added together. Assumed period definitions* (as-of date is 31 Dec 2025, so MTD is December).">
      <FilterBar />
      {d.status === 'loading' ? <Skeleton rows={6} /> : d.error ? <ErrorState error={d.error} retry={d.retry} /> : (
        <>
          <Grid cols={3}>
            {uomPresent.map((u) => (
              <Card key={u} title={`Quantity in ${u}`}>
                <div className="grid gap-2">{cur.map((r) => {
                  const prior = rows.find((x) => x.k === `${r.k}, prior year`)!
                  const ch = prior.q[u] ? (r.q[u] / prior.q[u] - 1) * 100 : null
                  return <div key={r.k} className="flex justify-between gap-3 items-baseline"><span className="caption">{r.k}</span>
                    <span><strong className="text-lg">{num(r.q[u])}</strong> <span className="caption">{u}</span>{ch != null && <Badge tone={ch > 0 ? 'warning' : 'success'}> {ch > 0 ? '+' : ''}{ch.toFixed(1)}% vs prior year</Badge>}</span></div>
                })}</div>
              </Card>))}
          </Grid>
          <Card title="Period table" tags={<Tag kind="Rule" />}>
            <DataTable name="mtd-ytd-consumption" rowKey={(r) => r.k} rows={rows} cols={[
              { key: 'p', header: 'Period', value: (r) => r.k }, { key: 'f', header: 'From', value: (r) => r.from }, { key: 't', header: 'To', value: (r) => r.to },
              ...UOMS.map((u) => ({ key: u, header: `Net qty (${u})`, num: true, value: (r: (typeof rows)[0]) => Math.round(r.q[u]), render: (r: (typeof rows)[0]) => num(r.q[u]) })),
            ]} />
            <Note>Dense daily file: 0 where nothing was issued. Filters apply through the materials in scope. Fiscal year runs April to March.</Note>
          </Card>
        </>)}
    </Page>
  )
}
