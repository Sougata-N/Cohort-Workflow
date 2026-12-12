import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadTable } from './loader'
import type { Material, Pipeline, Category } from './types'
import { parseFilters, scopeMaterials, withFilter, optionsFor, EMPTY_FILTERS } from './filters'
import { bandSummary, statusSummary, belowRop, excessValue, qtyByUom, sumBy, isOverstock } from './inventory'
import { orderQty } from './reorderRules'
import { inr, num } from './format'
import { toCsv } from './csv'
import { fiscalYear, quarterOf } from './series'
import { nomSlab, smiBand, variablePay } from './kpis'
import { similarity } from './insights'
import { transition, newDraft, addComment } from './workflow'

const mats = () => loadTable<Material>('materials.json')
const cats = () => loadTable<Category>('categories.json')

describe('filters', () => {
  it('parses filters from the URL and clears levels below a drill change', () => {
    const f = parseFilters(new URLSearchParams('wh=A&grp=B&type=ZSPR'))
    expect(f.wh).toBe('A'); expect(f.type).toBe('ZSPR')
    const g = withFilter({ ...EMPTY_FILTERS, wh: 'A', cat: 'C', grp: 'G', mat: 'M', type: 'ZSPR' }, 'cat', 'X')
    expect(g).toMatchObject({ wh: 'A', cat: 'X', grp: '', mat: '', type: 'ZSPR' })
  })
  it('scopes to stocked materials only and matches the published totals', async () => {
    const m = await mats(), c = await cats()
    const all = scopeMaterials(m, EMPTY_FILTERS, c)
    expect(all.length).toBe(m.filter((x) => x.in_totals).length)
    expect(all.every((x) => x.has_stock)).toBe(true)
    const t = scopeMaterials(m, { ...EMPTY_FILTERS, type: 'ZSPR' }, c)
    expect(t.every((x) => x.material_type === 'ZSPR')).toBe(true)
    expect(t.length).toBeLessThan(all.length)
  })
  it('cascades drill options: groups offered depend on the chosen category', async () => {
    const m = await mats(), c = await cats()
    const all = optionsFor('grp', m, EMPTY_FILTERS, c)
    const one = optionsFor('grp', m, { ...EMPTY_FILTERS, cat: 'Electrical Spares' }, c)
    expect(one.length).toBeGreaterThan(0); expect(one.length).toBeLessThan(all.length)
  })
})

describe('inventory selectors', () => {
  it('band and status counts add up to the scope', async () => {
    const s = scopeMaterials(await mats(), EMPTY_FILTERS, await cats())
    expect(sumBy(bandSummary(s), (b) => b.count)).toBe(s.length)
    expect(sumBy(statusSummary(s), (b) => b.count)).toBe(s.length)
    expect(sumBy(bandSummary(s), (b) => b.value)).toBeCloseTo(sumBy(s, (m) => m.inventory_value_inr), 0)
  })
  it('excess counts overstock materials only', async () => {
    const s = scopeMaterials(await mats(), EMPTY_FILTERS, await cats())
    expect(excessValue(s)).toBeCloseTo(sumBy(s.filter(isOverstock), (m) => m.excess_value_inr), 0)
  })
  it('keeps quantities per unit of measure', async () => {
    const s = scopeMaterials(await mats(), EMPTY_FILTERS, await cats())
    const q = qtyByUom(s, (m) => m.available_qty)
    expect(Object.keys(q).sort()).toEqual(['EA', 'L', 'SET'])
    expect(q.EA + q.L + q.SET).toBeCloseTo(sumBy(s, (m) => m.available_qty), 0)
  })
  it('flags below-ROP materials covered by the pipeline', async () => {
    const s = scopeMaterials(await mats(), EMPTY_FILTERS, await cats())
    const p = await loadTable<Pipeline>('pipeline.json')
    const r = belowRop(s, p)
    expect(r.length).toBeGreaterThan(0)
    for (const x of r) { expect(x.m.available_qty).toBeLessThanOrEqual(x.rop); expect(x.covered).toBe(x.position >= x.rop) }
    expect(r.some((x) => x.covered)).toBe(true)
  })
})

describe('rules', () => {
  it('order quantity goes to max, honours MOQ and multiple, never negative', () => {
    expect(orderQty(100, 500, 0, 1)).toBe(400)
    expect(orderQty(100, 500, 50, 25)).toBe(400)
    expect(orderQty(490, 500, 50, 25)).toBe(50)
    expect(orderQty(100, 507, 1, 10)).toBe(410)
    expect(orderQty(600, 500, 10, 5)).toBe(0)
  })
  it('NOM slabs follow the brief', () => {
    expect([0.9, 1, 1.5, 2.5, 3.5, 4.4, 7, 8].map(nomSlab)).toEqual([0, 0, 10, 15, 20, 25, 25, 35])
  })
  it('SMI bands: incentive on fall, undefined above 30', () => {
    expect(smiBand(3)).toMatchObject({ inc: 0, pen: 1 }); expect(smiBand(22)).toMatchObject({ inc: 5, pen: 5 }); expect(smiBand(28)).toMatchObject({ inc: 8 }); expect(smiBand(31)).toBeNull()
  })
  it('variable pay is paid only if NOM and SMI both fall', () => {
    const base = { nomDays: 4.4, avgValue: 1e9, avgDoh: 100 }
    expect(variablePay({ ...base, smiNow: 120, smiPrev: 100 }).eligible).toBe(false)
    expect(variablePay({ ...base, nomDays: 0, smiNow: 80, smiPrev: 100 }).eligible).toBe(false)
    const r = variablePay({ ...base, smiNow: 78e6, smiPrev: 100e6 })
    expect(r.eligible).toBe(true); expect(r.slab).toBe(25); expect(r.nomPay).toBeCloseTo(4.4 * 1e7 * 0.08 * 0.25, 2); expect(r.smiPay).toBeGreaterThan(0)
  })
  it('duplicate similarity ignores case, order and small typos but not sizes', () => {
    expect(similarity('Pump Casing Gasket 300MM', 'gasket pump casing 300mm')).toBe(1)
    expect(similarity('Pump Casing Gasket 300MM', 'Pump Casing Gaskit 300MM')).toBeGreaterThan(0.85)
    expect(similarity('Pump Casing Gasket 300MM', 'Pump Casing Gasket 400MM')).toBeLessThan(0.8)
  })
})

describe('formats, csv, fiscal calendar', () => {
  it('formats INR in lakh and crore with Indian grouping', () => {
    expect(inr(12345678)).toBe('INR 1.23 Cr'); expect(inr(250000)).toBe('INR 2.5 L'); expect(inr(9999)).toBe('INR 9,999'); expect(inr(-20000000)).toBe('-INR 2 Cr'); expect(num(1234567)).toBe('12,34,567')
  })
  it('CSV escapes commas, quotes and newlines', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"'], [1, null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n1,')
  })
  it('fiscal year runs April to March', () => {
    expect(fiscalYear('2025-03-31')).toBe('FY2024-25'); expect(fiscalYear('2025-04-01')).toBe('FY2025-26'); expect(fiscalYear('2025-12')).toBe('FY2025-26')
    expect(quarterOf('2025-12')).toBe('FY2025-26 Q3'); expect(quarterOf('2026-02')).toBe('FY2025-26 Q4')
  })
})

describe('workflow', () => {
  it('moves stages, records history and comments, and is a no-op for the same stage', () => {
    let d = newDraft({ id: 'M', material_id: 'M', uom: 'EA', qty: 5, value_inr: 10, pr_date: '2026-01-01', pr_type: 'ZSTD' }, '2026-01-01T00:00:00Z')
    expect(d.stage).toBe('Suggested')
    d = transition(d, 'Under review', 'Stores planner', 'checking')
    d = transition(d, 'Approved', 'Plant manager', 'ok')
    expect(transition(d, 'Approved', 'x', 'y')).toBe(d)
    d = addComment(d, 'Stores planner', 'noted')
    expect(d.history.map((h) => h.to)).toEqual(['Suggested', 'Under review', 'Approved']); expect(d.comments).toHaveLength(1)
  })
})

describe('data files', () => {
  it('manifest labels the data and carries refresh times', () => {
    const m = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'))
    expect(m.refresh.last_refresh_ist).toBeTruthy(); expect(m.refresh.next_refresh_ist).toBeTruthy(); expect(m.data_label).toMatch(/imulated/)
  })
  it('materials are one plant, ZSPR and ZSPN only', async () => {
    const m = await mats(); expect(new Set(m.map((x) => x.material_type))).toEqual(new Set(['ZSPR', 'ZSPN']))
  })
})
