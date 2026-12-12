import { useState } from 'react'
import { variablePay, nomSlab } from '../data/kpis'
import { inr } from '../data/format'
import { Card, Badge, Tile, Grid, Note } from './ui'

export interface PayInput { nomDays: number; avgValue: number; avgDoh: number; smiNow: number; smiPrev: number; netInitiatives: number; quarter: string }

/** Variable pay statement, illustrative only. Computed from the NOM and SMI rules in the brief; editable inputs. */
export function PayCard({ input }: { input: PayInput }) {
  const [days, setDays] = useState(input.nomDays)
  const smiNow = input.smiNow
  const r = variablePay({ nomDays: days, avgValue: input.avgValue, avgDoh: input.avgDoh, smiNow, smiPrev: input.smiPrev })
  return (
    <Card title={`Variable pay statement, ${input.quarter}`} tags={<><Badge tone="warning">Illustrative only</Badge><Badge tone="sim">Simulated - not connected</Badge></>}>
      <div className="flex gap-3 items-end flex-wrap no-print">
        <label><span className="label">NOM days cut (editable)</span><input className="field !w-32" type="number" step="0.1" value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
      </div>
      <Grid cols={4}>
        <Tile label="NOM days cut" value={`${days.toFixed(2)} d`} sub={`slab ${nomSlab(days)}%`} />
        <Tile label="SMI change vs prior quarter end" value={`${r.smiPct.toFixed(1)}%`} sub={`${inr(input.smiPrev)} to ${inr(smiNow)}`} tone={r.smiPct > 0 ? 'danger' : 'success'} />
        <Tile label="Eligible" value={r.eligible ? 'Yes' : 'No'} sub={r.reason} tone={r.eligible ? 'success' : 'warning'} />
        <Tile label="Total (illustrative)" value={inr(r.total)} full={r.total} sub={`NOM ${inr(r.nomPay)} + SMI ${inr(r.smiPay)}`} />
      </Grid>
      <Note>NOM amount = days x (average value / average DOH) x 8% x slab. SMI amount = change in INR x 8% x rate (incentive on a fall, penalty on a rise; above 30% undefined). Paid only if NOM and SMI both fall. Average value {inr(input.avgValue)}, average DOH {input.avgDoh.toFixed(1)} d. Listed initiatives with an effective date in the quarter add {inr(input.netInitiatives)} to inventory value (bulk purchases, simulated); they act on gross inventory and are not netted from NOM or SMI here because the files do not say which band they fall in (HZL to confirm*). Not a pay promise.</Note>
    </Card>
  )
}
