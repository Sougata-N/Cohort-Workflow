import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { PurchaseReq } from '../data/types'
import { adviseRequisitions, savingsByFy, TOLERANCE } from '../data/savings'
import { HOLDING_RATE } from '../data/insights'
import { inr, num, pct } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

const FYS = ['FY2024-25', 'FY2025-26']

export default function Savings() {
  const { scoped, filters } = useData()
  const pr = useTable<PurchaseReq>('purchase_requisitions.json')
  const adv = useMemo(() => (pr.data ? adviseRequisitions(pr.data.filter((p) => !filters.prt || p.pr_type === filters.prt), scoped) : []), [pr.data, scoped, filters.prt])
  const sums = useMemo(() => FYS.map((f) => savingsByFy(adv, f)), [adv])
  const cur = sums[1]
  return (
    <Page title="Savings from advised quantities" subtitle="What each requisition asked for against the quantity the order-up-to-max rule advises, the requisition count, and the holding cost of the difference at 8% a year*.">
      <FilterBar ignored={['fy']} />
      {pr.status === 'loading' ? <Skeleton rows={6} /> : pr.error ? <ErrorState error={pr.error} retry={pr.retry} /> : (<>
        <Grid cols={4}>
          <Tile label={`Requisitions ${cur.fy}`} value={num(cur.prs)} sub={`${num(cur.advisedPrs)} still needed under the rule, ${num(cur.avoidable)} not needed`} />
          <Tile label="Current quantity value" value={inr(cur.currentValue)} full={cur.currentValue} sub="requisition quantity x unit cost" />
          <Tile label="Advised quantity value" value={inr(cur.advisedValue)} full={cur.advisedValue} sub="rule quantity x unit cost" />
          <Tile label="Holding cost of the reduction" value={inr(cur.holding)} full={cur.holding} sub={`${inr(cur.reductionValue)} x ${HOLDING_RATE * 100}% a year*`} tone="success" />
        </Grid>
        <Card title="Current vs advised, by fiscal year" tags={<><Tag kind="Rule" /><Badge>Simulated data</Badge><Badge>Assumed* 8% a year</Badge></>}>
          <DataTable name="savings-by-fy" rowKey={(r) => r.fy} rows={sums} hideExport={false} cols={[
            { key: 'f', header: 'Fiscal year', value: (r) => r.fy }, { key: 'n', header: 'PRs', num: true, value: (r) => r.prs },
            { key: 'a', header: 'PRs still needed', num: true, value: (r) => r.advisedPrs }, { key: 'x', header: 'PRs not needed', num: true, value: (r) => r.avoidable },
            { key: 'c', header: 'Current value (INR)', num: true, value: (r) => r.currentValue, render: (r) => <span title={String(r.currentValue)}>{inr(r.currentValue)}</span> },
            { key: 'v', header: 'Advised value (INR)', num: true, value: (r) => r.advisedValue, render: (r) => <span title={String(r.advisedValue)}>{inr(r.advisedValue)}</span> },
            { key: 'r', header: 'Reduction where PR > advice (INR)', num: true, value: (r) => r.reductionValue, render: (r) => <span title={String(r.reductionValue)}>{inr(r.reductionValue)}</span> },
            { key: 'h', header: 'Holding at 8% a year (INR)', num: true, value: (r) => r.holding, render: (r) => <span title={String(r.holding)}>{inr(r.holding)}</span> },
            { key: 'p', header: `PRs within ${TOLERANCE * 100}% of advice`, num: true, value: (r) => r.perAdvice * 100, render: (r) => pct(r.perAdvice) },
          ]} />
          <Note>Advised quantity = order up to max stock from the stock plus on-order position on the requisition, at least the minimum order quantity, rounded up to the order multiple. Max stock, MOQ and multiple are the plant parameters as of 31 Dec 2025, applied to older requisitions*. The reduction counts only requisitions that asked for more than advised; requisitions that asked for less add nothing, so the current and advised totals do not subtract to it. Cancelled requisitions are left out. Not realised savings: working demo on simulated data.</Note>
        </Card>
        <Card title="Largest requisition reductions, latest fiscal year" tags={<Tag kind="Rule" />}>
          <DataTable name="savings-requisitions" rowKey={(r) => r.pr.pr_number + r.pr.pr_item} rows={adv.filter((a) => a.pr.fiscal_year === cur.fy).sort((a, b) => b.valueReduction - a.valueReduction)} limit={25} cols={[
            { key: 'p', header: 'PR', value: (r) => r.pr.pr_number }, { key: 'm', header: 'Material', value: (r) => r.pr.material_id }, { key: 't', header: 'PR type', value: (r) => r.pr.pr_type },
            { key: 'd', header: 'Requested', value: (r) => r.pr.request_date },
            { key: 'c', header: 'Current qty', num: true, value: (r) => r.current, render: (r) => `${num(r.current)} ${r.pr.uom}` },
            { key: 'a', header: 'Advised qty', num: true, value: (r) => r.advised, render: (r) => `${num(r.advised)} ${r.pr.uom}` },
            { key: 'v', header: 'Value reduction (INR)', num: true, value: (r) => r.valueReduction, render: (r) => <span title={String(r.valueReduction)}>{inr(r.valueReduction)}</span> },
          ]} />
        </Card>
      </>)}
    </Page>
  )
}
