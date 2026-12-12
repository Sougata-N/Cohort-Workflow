import { useState } from 'react'
import type { Material } from '../data/types'
import { opportunity, HOLDING_RATE } from '../data/insights'
import { inr, pct } from '../data/format'
import { Card, Tile, Grid, Badge, Note } from './ui'

/** Item 12: excess (overstock only) plus SM / NM / obsolete value, each material once. Target is editable (default 10%). */
export function Opportunity({ mats }: { mats: Material[] }) {
  const [target, setTarget] = useState(10)
  const o = opportunity(mats)
  const met = o.pct * 100 <= target
  return (
    <Card title="Inventory reduction opportunity" tags={<><Badge>Rule</Badge><Badge>Assumed*: 8% a year holding cost</Badge></>}
      actions={<label className="flex items-center gap-2"><span className="label !mb-0">Target (% of inventory)</span><input className="field !w-24" type="number" min={0} max={100} step={1} value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-label="Opportunity target percent" /></label>}>
      <Grid cols={4}>
        <Tile label="Opportunity" value={inr(o.value)} full={o.value} sub={`Idle ${inr(o.idle)} + excess ${inr(o.excess)}`} />
        <Tile label="Share of inventory value" value={pct(o.pct)} sub={`vs target ${target}%`} tone={met ? 'success' : 'warning'} />
        <Tile label="Working capital that could be released" value={inr(o.value)} full={o.value} sub="if the full opportunity is cleared" />
        <Tile label="Holding cost avoided per year" value={inr(o.value * HOLDING_RATE)} full={o.value * HOLDING_RATE} sub="8% of opportunity*" />
      </Grid>
      <Note>Each material is counted once: slow moving, non moving and obsolete materials at full value; active materials only for stock above 1.5 x max (overstock). The 3, 6 and 12 month release schedule is not built: no disposal plan is in the data.</Note>
    </Card>
  )
}
