import { useMemo } from 'react'
import { useIdleHistory } from '../data/useHistory'
import { backtestHorizon, HORIZONS, originMonths, type RuleName } from '../data/horizonBacktest'
import { pct } from '../data/format'
import { Card, Tag, Badge, Skeleton, ErrorState, Note } from './ui'
import { DataTable } from './DataTable'

const RULES: { k: RuleName; t: string }[] = [{ k: 'bound', t: 'Worst-case bound (every Active material)' }, { k: 'rate', t: 'Low issue rate (2 or fewer issues in 365 days)' }]

/** Item 4: per-horizon backtest of the Active to SM / NM prediction, scored at month-ends to 31 Dec 2025. Uses all stocked materials, not the filters. */
export function HorizonBacktest() {
  const h = useIdleHistory()
  const rows = useMemo(() => {
    if (!h.idx) return []
    return RULES.flatMap((r) => HORIZONS.map((n) => ({ rule: r.t, h: n, ...backtestHorizon(h.mats, h.idx!, n, r.k) })))
  }, [h.idx, h.mats])
  const first = originMonths()[0]
  return (
    <Card title="Backtest of the Active to SM / NM prediction, by horizon" tags={<><Tag kind="Backtest" /><Badge>Rule, no training</Badge></>}>
      {h.loading ? <Skeleton rows={4} /> : h.error ? <ErrorState error={h.error} retry={h.retry} /> : (<>
        <DataTable name="idle-horizon-backtest" rowKey={(r) => r.rule + r.h} rows={rows} cols={[
          { key: 'r', header: 'Rule', value: (r) => r.rule }, { key: 'h', header: 'Horizon (months)', num: true, value: (r) => r.h }, { key: 'o', header: 'Month-end origins', num: true, value: (r) => r.origins },
          { key: 'tp', header: 'Found', num: true, value: (r) => r.tp }, { key: 'fn', header: 'Missed', num: true, value: (r) => r.fn }, { key: 'fp', header: 'False alarms', num: true, value: (r) => r.fp },
          { key: 'p', header: 'Precision', num: true, value: (r) => r.precision, render: (r) => pct(r.precision) }, { key: 'c', header: 'Recall', num: true, value: (r) => r.recall, render: (r) => pct(r.recall) },
        ]} />
        <Note>Backtest: origins are month-ends from {first} whose outcome month-end is on or before 31 Dec 2025. At each origin, Active materials (idle 90 days or fewer) are predicted to turn SM or NM (idle over 90 days) within the horizon; the outcome is read from the daily issues. A material counts once per origin. The 12-month horizon uses origins from Jan 2023 to Dec 2024 (24), the 6-month to Jun 2025 (30), the 3-month to Sep 2025 (33). Both rules were fixed before scoring and nothing was tuned on the outcome. The bound catches every change but also alarms on every other material; the low-rate rule rarely alarms wrongly but misses most changes. Counts are material-origin pairs and are not added across horizons. This is the rule-based score, not the label scoring (labels are kept outside the served folder).</Note>
      </>)}
    </Card>
  )
}
