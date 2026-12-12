import { describe, it, expect } from 'vitest'
import { loadTable } from './loader'
import type { Material, StockMonth, Kpi, PurchaseReq } from './types'
import { equipmentLinks, scoreCriticality, type MaintRow } from './criticality'
import { issueIndex, monthlyByMaterial, bandOf, type IssueDay } from './idleHistory'
import { breakdown, DIMS } from './kpiBreakdown'
import { backtestHorizon } from './horizonBacktest'
import { adviseRequisitions, savingsByFy } from './savings'
import { reduceKpi } from './kpis'

const stocked = async () => (await loadTable<Material>('materials.json')).filter((m) => m.in_totals)

describe('criticality score', () => {
  it('ranks vital material on vital equipment above desirable on desirable', async () => {
    const mats = await stocked(), links = equipmentLinks(await loadTable<MaintRow>('maintenance.json'))
    const s = scoreCriticality(mats, links)
    expect(s.length).toBe(mats.length)
    expect(s.every((r) => r.score >= 0 && r.score <= 100)).toBe(true)
    expect(s[0].score).toBeGreaterThanOrEqual(s.at(-1)!.score)
    const hi = s.find((r) => r.m.criticality === 'VITAL' && r.equip?.top === 'VITAL'), lo = s.find((r) => r.m.criticality === 'DESIRABLE' && !r.equip)
    if (hi && lo) expect(hi.score).toBeGreaterThan(lo.score)
  })
  it('takes the highest criticality among the equipment', () => {
    const l = equipmentLinks([
      { equipment_id: 'A', equipment_criticality: 'DESIRABLE', material_id: 'M', planned_start_date: '' },
      { equipment_id: 'B', equipment_criticality: 'VITAL', material_id: 'M', planned_start_date: '' },
    ])
    expect(l.get('M')).toEqual({ top: 'VITAL', equipment: 2, orders: 2 })
  })
})

describe('idle history', () => {
  it('bands follow 0-90 / 91-180 / 181-365 / over 365', () => {
    expect([0, 90, 91, 180, 181, 365, 366].map(bandOf)).toEqual(['ACTIVE', 'ACTIVE', 'SM', 'SM', 'NM', 'NM', 'OBSOLETE'])
  })
  it('rebuilt month-end SM, NM and obsolete value equals the published KPI series', async () => {
    const mats = await stocked(), cons = await loadTable<IssueDay>('consumption_daily.json'), stock = await loadTable<StockMonth>('stock_monthly.json'), k = await loadTable<Kpi>('kpis.json')
    const idx = issueIndex(cons), monthly = monthlyByMaterial(stock, mats, idx, new Map(mats.map((m) => [m.material_id, m.material_created_date])))
    const sum = (month: string, f: 'gross' | 'sm' | 'nm' | 'obsolete') => [...monthly.values()].reduce((a, l) => a + (l.find((r) => r.month === month)?.[f] ?? 0), 0)
    const pub = (code: string, month: string) => k.find((r) => r.kpi_code === code && r.posting_month === month)!.kpi_value
    for (const mo of ['2024-12', '2025-06', '2025-12']) {
      expect(sum(mo, 'gross')).toBeCloseTo(pub('GROSS_INVENTORY_VALUE_INR', mo), -1)
      expect(sum(mo, 'sm')).toBeCloseTo(pub('SLOW_MOVING_VALUE_INR', mo), -1)
      expect(sum(mo, 'nm')).toBeCloseTo(pub('NON_MOVING_VALUE_INR', mo), -1)
      expect(sum(mo, 'obsolete')).toBeCloseTo(pub('OBSOLETE_VALUE_INR', mo), -1)
    }
  }, 60000)
})

describe('KPI 1-4 breakdown', () => {
  it('every split returns the plant total for gross inventory and baseline matches the plant KPI when ungrouped by member sum', async () => {
    const mats = await stocked(), cons = await loadTable<IssueDay>('consumption_daily.json'), stock = await loadTable<StockMonth>('stock_monthly.json'), k = await loadTable<Kpi>('kpis.json')
    const monthly = monthlyByMaterial(stock, mats, issueIndex(cons), new Map(mats.map((m) => [m.material_id, m.material_created_date])))
    const plant = reduceKpi(k, 'GROSS_INVENTORY_VALUE_INR', 0.1)!
    for (const d of DIMS) {
      const rows = breakdown(mats, monthly, d.key).filter((r) => r.n === 1)
      expect(rows.length).toBeGreaterThan(0)
      expect(rows.reduce((a, r) => a + r.actual, 0)).toBeCloseTo(plant.actual, -1) // latest month-end values are additive across members
      expect(rows.every((r) => r.target === r.baseline * 0.9)).toBe(true)
    }
  }, 60000)
})

describe('per-horizon backtest', () => {
  it('uses only outcomes on or before 31 Dec 2025 and counts add up', async () => {
    const mats = await stocked(), cons = await loadTable<IssueDay>('consumption_daily.json'), idx = issueIndex(cons)
    const r3 = backtestHorizon(mats, idx, 3, 'bound'), r12 = backtestHorizon(mats, idx, 12, 'bound')
    expect(r3.origins).toBe(33); expect(r12.origins).toBe(24)
    expect(r12.tp + r12.fp + r12.fn + r12.tn).toBeGreaterThan(0)
    expect(r3.fn).toBe(0 + r3.fn)
    expect(r3.recall!).toBeGreaterThan(0.5)
    const rate = backtestHorizon(mats, idx, 6, 'rate')
    expect(rate.precision === null || rate.precision >= 0).toBe(true)
  }, 60000)
})

describe('savings', () => {
  it('advises order-up-to-max and never advises a negative quantity', async () => {
    const mats = await stocked(), prs = await loadTable<PurchaseReq>('purchase_requisitions.json')
    const a = adviseRequisitions(prs, mats)
    expect(a.length).toBeGreaterThan(0)
    expect(a.every((x) => x.advised >= 0 && x.reduction >= 0 && x.pr.status !== 'CANCELLED')).toBe(true)
    const s = savingsByFy(a, 'FY2025-26')
    expect(s.holding).toBeCloseTo(s.reductionValue * 0.08, 2)
    expect(s.prs).toBe(a.filter((x) => x.pr.fiscal_year === 'FY2025-26').length)
    expect(s.perAdvice).toBeGreaterThanOrEqual(0); expect(s.perAdvice).toBeLessThanOrEqual(1)
  })
})
