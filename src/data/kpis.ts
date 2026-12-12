// KPI definitions computed from the published source series (kpis.json) and facts. Baseline 1-3 = lowest month-end of the prior fiscal year.
import type { Kpi } from './types'
import { kpiSeries, fiscalYear } from './series'

export interface KpiCalc { baseline: number; target: number; actual: number; asOfMonth: string; change: number; met: boolean; baseFy: string }
export const priorFy = (fy: string) => { const y = Number(fy.slice(2, 6)) - 1; return `FY${y}-${String(y + 1).slice(2)}` }

/** Lower is better: target = baseline x (1 - cut). Baseline = lowest prior-FY month-end value. Actual = latest month-end. */
export function reduceKpi(rows: Kpi[], code: string, cut: number): KpiCalc | null {
  const s = kpiSeries(rows, code)
  const last = s.at(-1)
  if (!last) return null
  const fy = fiscalYear(last.posting_month), pf = priorFy(fy)
  const prior = s.filter((r) => r.fiscal_year === pf)
  if (!prior.length) return null
  const baseline = Math.min(...prior.map((r) => r.kpi_value))
  const target = baseline * (1 - cut)
  return { baseline, target, actual: last.kpi_value, asOfMonth: last.posting_month, change: baseline ? last.kpi_value / baseline - 1 : 0, met: last.kpi_value <= target, baseFy: pf }
}

/** KPI 13: days on hand cut = average month DOH of the prior FY minus the average of the months of the current quarter. */
export function nomDaysCut(rows: Kpi[], quarterMonths: string[]) {
  const s = kpiSeries(rows, 'DAYS_ON_HAND')
  const last = s.find((r) => r.posting_month === quarterMonths.at(-1))
  if (!last) return null
  const pf = priorFy(last.fiscal_year)
  const prior = s.filter((r) => r.fiscal_year === pf)
  const cur = s.filter((r) => quarterMonths.includes(r.posting_month))
  if (!prior.length || !cur.length) return null
  const avg = (a: Kpi[]) => a.reduce((x, r) => x + r.kpi_value, 0) / a.length
  return { priorAvg: avg(prior), curAvg: avg(cur), cut: avg(prior) - avg(cur), months: cur.length, priorFy: pf }
}

export const NOM_SLABS = [{ max: 1, rate: 0 }, { max: 2, rate: 10 }, { max: 3, rate: 15 }, { max: 4, rate: 20 }, { max: 7, rate: 25 }, { max: Infinity, rate: 35 }]
export const nomSlab = (days: number) => NOM_SLABS.find((s) => days <= s.max)!.rate

/** SMI bands: % change vs prior quarter end -> [incentive rate, penalty rate]; above 30 is undefined. */
export const SMI_BANDS = [{ max: 5, inc: 0, pen: 1 }, { max: 10, inc: 0, pen: 2 }, { max: 20, inc: 0, pen: 5 }, { max: 25, inc: 5, pen: 5 }, { max: 30, inc: 8, pen: 5 }]
export function smiBand(absPct: number) { return SMI_BANDS.find((b) => absPct <= b.max) ?? null }

export interface PayResult { eligible: boolean; reason: string; nomPay: number; smiPay: number; smiKind: 'incentive' | 'penalty' | 'none' | 'undefined'; total: number; slab: number; smiPct: number }
/** Illustrative variable pay. NOM: days x (avg value / avg DOH) x 8% x slab. SMI: change in INR Cr x 8% x rate. Only when NOM and SMI both fall. */
export function variablePay(a: { nomDays: number; avgValue: number; avgDoh: number; smiNow: number; smiPrev: number }): PayResult {
  const slab = nomSlab(a.nomDays), smiPct = a.smiPrev ? (a.smiNow / a.smiPrev - 1) * 100 : 0
  const base: PayResult = { eligible: false, reason: '', nomPay: 0, smiPay: 0, smiKind: 'none', total: 0, slab, smiPct }
  if (!(a.nomDays > 0 && smiPct < 0)) return { ...base, reason: 'Not eligible: both days on hand and slow-moving value must fall.' }
  const nomPay = a.avgDoh ? a.nomDays * (a.avgValue / a.avgDoh) * 0.08 * (slab / 100) : 0
  const band = smiBand(Math.abs(smiPct))
  if (!band) return { ...base, eligible: true, reason: 'SMI change above 30%: rate undefined, no SMI amount.', nomPay, smiKind: 'undefined', total: nomPay }
  const crores = Math.abs(a.smiNow - a.smiPrev) / 1e7
  const smiPay = crores * 0.08 * (band.inc / 100) * 1e7
  return { ...base, eligible: true, reason: 'Both fell.', nomPay, smiPay, smiKind: band.inc ? 'incentive' : 'none', total: nomPay + smiPay }
}
