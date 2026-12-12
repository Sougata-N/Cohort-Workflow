// Item 4 backtest: does an Active material turn slow or non moving (idle more than 90 days) within 3, 6 or 12 months?
// Origins are month-ends from Jan 2023 whose target month-end is on or before 31 Dec 2025, so every outcome is known.
// Two rules, both fixed in advance (no tuning on the outcome):
//   bound: predicts a change for every Active material (nothing is issued in the horizon). Worst case.
//   rate:  predicts a change when the material had at most 2 issues in the 365 days before the origin.
import type { Material } from './types'
import { dayNo, idleDaysAt, upper, monthEndIso } from './idleHistory'

export const HORIZONS = [3, 6, 12] as const
export const LAST_OUTCOME = '2025-12-31'
export interface Score { origins: number; tp: number; fp: number; fn: number; tn: number; precision: number | null; recall: number | null }
export type RuleName = 'bound' | 'rate'

const addMonths = (ym: string, n: number) => {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export const originMonths = (from = '2023-01', to = '2025-12') => {
  const out: string[] = []
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m)
  return out
}

export function backtestHorizon(mats: Material[], idx: Map<string, number[]>, h: number, rule: RuleName): Score {
  let tp = 0, fp = 0, fn = 0, tn = 0, origins = 0
  for (const om of originMonths()) {
    const target = monthEndIso(addMonths(om, h))
    if (target > LAST_OUTCOME) continue
    origins++
    const o = dayNo(monthEndIso(om)), t = dayNo(target)
    for (const m of mats) {
      const created = m.material_created_date ?? null
      if (created && dayNo(created) > o) continue
      if (idleDaysAt(idx, m.material_id, created, o) > 90) continue // only Active at the origin
      const l = idx.get(m.material_id) ?? []
      const predicted = rule === 'bound' ? true : upper(l, o) - upper(l, o - 365) <= 2
      const actual = idleDaysAt(idx, m.material_id, created, t) > 90
      if (predicted && actual) tp++; else if (predicted) fp++; else if (actual) fn++; else tn++
    }
  }
  return { origins, tp, fp, fn, tn, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null }
}
