// Time-series helpers: KPI source series, shutdown shading, fiscal-year helpers.
import type { Kpi, Shutdown } from './types'

export const kpiSeries = (rows: Kpi[], code: string) =>
  rows.filter((r) => r.kpi_code === code).sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))

/** Fiscal year (April-March) of a YYYY-MM or YYYY-MM-DD date, e.g. 2025-12 -> FY2025-26. */
export function fiscalYear(date: string): string {
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7))
  const start = m >= 4 ? y : y - 1
  return `FY${start}-${String((start + 1) % 100).padStart(2, '0')}`
}
export const quarterOf = (month: string) => {
  const m = Number(month.slice(5, 7)), y = Number(month.slice(0, 4))
  const fyStart = m >= 4 ? y : y - 1
  const q = m >= 4 && m <= 6 ? 1 : m <= 9 && m >= 7 ? 2 : m >= 10 ? 3 : 4
  return `FY${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')} Q${q}`
}

/** ECharts markArea data for shutdowns that overlap the axis range (categories are YYYY-MM-DD or YYYY-MM). */
export function shutdownAreas(sd: Shutdown[], from: string, to: string, monthly = false, color = '') {
  return sd
    .filter((s) => s.planned_end_date >= from && s.planned_start_date <= to)
    .map((s) => [
      { name: `${s.shutdown_id} shutdown`, xAxis: monthly ? s.planned_start_date.slice(0, 7) : s.planned_start_date, itemStyle: { color } },
      { xAxis: monthly ? s.planned_end_date.slice(0, 7) : s.planned_end_date },
    ])
}

export const monthsBetween = (from: string, to: string) => {
  const out: string[] = []
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7))
  const ey = Number(to.slice(0, 4)), em = Number(to.slice(5, 7))
  while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++ } }
  return out
}
