// Global filters, kept in the URL. Drill order: warehouse > category > group > material, then the other dimensions.
import type { Material, Category, PurchaseReq } from './types'

export interface Filters {
  wh: string; cat: string; grp: string; mat: string; type: string; crit: string; cls: string; sd: string; prt: string; fy: string
}
export const FILTER_KEYS = ['wh', 'cat', 'grp', 'mat', 'type', 'crit', 'cls', 'sd', 'prt', 'fy'] as const
export type FilterKey = (typeof FILTER_KEYS)[number]
export const EMPTY_FILTERS: Filters = { wh: '', cat: '', grp: '', mat: '', type: '', crit: '', cls: '', sd: '', prt: '', fy: '' }
export const FILTER_LABEL: Record<FilterKey, string> = {
  wh: 'Warehouse', cat: 'Category', grp: 'Material group', mat: 'Material', type: 'Material type', crit: 'Criticality',
  cls: 'Movement class', sd: 'Shutdown material', prt: 'PR type', fy: 'Fiscal year',
}
const DRILL: FilterKey[] = ['wh', 'cat', 'grp', 'mat']

export function parseFilters(p: URLSearchParams): Filters {
  const f = { ...EMPTY_FILTERS }
  for (const k of FILTER_KEYS) f[k] = p.get(k) ?? ''
  return f
}

export const categoryOf = (cats: Category[], group: string) => cats.find((c) => c.material_group === group)?.business_category ?? 'Unmapped'

/** Material-level filters. Totals only ever include materials with stock (in_totals). */
export function matchMaterial(m: Material, f: Filters, cats: Category[]): boolean {
  return (!f.wh || m.storage_location_id === f.wh) &&
    (!f.cat || categoryOf(cats, m.material_group) === f.cat) &&
    (!f.grp || m.material_group === f.grp) &&
    (!f.mat || m.material_id === f.mat) &&
    (!f.type || m.material_type === f.type) &&
    (!f.crit || m.criticality === f.crit) &&
    (!f.cls || m.idle_band_rule === f.cls) &&
    (!f.sd || m.shutdown_material_flag === f.sd)
}
export const scopeMaterials = (mats: Material[], f: Filters, cats: Category[], includeNoStock = false) =>
  mats.filter((m) => (includeNoStock || m.in_totals) && matchMaterial(m, f, cats))

export const materialIds = (mats: Material[]) => new Set(mats.map((m) => m.material_id))

export const matchPr = (r: PurchaseReq, f: Filters, ids: Set<string>) =>
  ids.has(r.material_id) && (!f.prt || r.pr_type === f.prt) && (!f.fy || r.fiscal_year === f.fy)

/** Options for a filter, cascading: a drill level only offers values that exist under the levels above it. */
export function optionsFor(key: FilterKey, mats: Material[], f: Filters, cats: Category[]): string[] {
  const idx = DRILL.indexOf(key)
  const upper: Filters = { ...EMPTY_FILTERS }
  if (idx >= 0) for (const k of DRILL.slice(0, idx)) upper[k] = f[k]
  const base = mats.filter((m) => m.in_totals && matchMaterial(m, upper, cats))
  const pick = (fn: (m: Material) => string | null) => [...new Set(base.map(fn).filter((x): x is string => !!x))].sort()
  switch (key) {
    case 'wh': return pick((m) => m.storage_location_id)
    case 'cat': return pick((m) => categoryOf(cats, m.material_group))
    case 'grp': return pick((m) => m.material_group)
    case 'mat': return pick((m) => m.material_id)
    case 'type': return pick((m) => m.material_type)
    case 'crit': return pick((m) => m.criticality)
    case 'cls': return pick((m) => m.idle_band_rule)
    case 'sd': return pick((m) => m.shutdown_material_flag)
    default: return []
  }
}

/** Setting a drill level clears the levels below it, so the filters never describe an empty set by accident. */
export function withFilter(f: Filters, key: FilterKey, value: string): Filters {
  const next = { ...f, [key]: value }
  const idx = DRILL.indexOf(key)
  if (idx >= 0) for (const k of DRILL.slice(idx + 1)) next[k] = ''
  return next
}
export const activeFilters = (f: Filters) => FILTER_KEYS.filter((k) => f[k])
