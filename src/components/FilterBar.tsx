import { useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { useData } from '../data/context'
import { FILTER_KEYS, FILTER_LABEL, optionsFor, activeFilters, type FilterKey } from '../data/filters'
import { label } from '../data/format'

export type FilterScope = FilterKey[] | 'all'

/** Global filters, kept in the URL. Drill order: warehouse > category > group > material, then the rest.
 *  `ignored` lists filters that the current screen cannot apply (shown as a note, never a wrong number). */
export function FilterBar({ ignored = [] as FilterKey[], hide = [] as FilterKey[] }) {
  const { filters, setFilter, clearFilters, materials, categories, dims, scoped } = useData()
  const [open, setOpen] = useState(false)
  const active = activeFilters(filters)
  const shown = FILTER_KEYS.filter((k) => !hide.includes(k))
  const opts = (k: FilterKey): { v: string; t: string }[] => {
    if (k === 'prt') return dims.pr_types.map((p) => ({ v: p.pr_type, t: `${p.pr_type} - ${p.pr_type_desc}` }))
    if (k === 'fy') return ['FY2021-22', 'FY2022-23', 'FY2023-24', 'FY2024-25', 'FY2025-26'].map((v) => ({ v, t: v }))
    if (k === 'wh') return optionsFor(k, materials, filters, categories).map((v) => ({ v, t: dims.storage_locations.find((s) => s.storage_location_id === v)?.storage_location_desc ?? v }))
    if (k === 'sd') return [{ v: 'Y', t: 'Shutdown materials' }, { v: 'N', t: 'Other materials' }]
    if (k === 'cls') return optionsFor(k, materials, filters, categories).map((v) => ({ v, t: label(v) }))
    return optionsFor(k, materials, filters, categories).map((v) => ({ v, t: k === 'mat' ? v : label(v) }))
  }
  return (
    <div className="card !p-3 no-print" role="search" aria-label="Filters">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button className="btn btn-sm sm:hidden" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal size={14} aria-hidden />Filters{active.length ? ` (${active.length})` : ''}</button>
        <span className="caption hidden sm:inline">Plant {dims.plant.plant_id} - {dims.plant.plant_name} (single plant). Drill: warehouse, category, group, material.</span>
        <span className="caption" data-testid="scope-count">{scoped.length} stocked materials in scope</span>
      </div>
      <div className={`${open ? 'grid' : 'hidden'} sm:grid grid-cols-2 md:grid-cols-5 gap-3 mt-3`}>
        {shown.map((k) => (
          <label key={k} className="min-w-0"><span className="label">{FILTER_LABEL[k]}{ignored.includes(k) ? ' (not applied here)' : ''}</span>
            <select className="field" value={filters[k]} onChange={(e) => setFilter(k, e.target.value)} aria-label={FILTER_LABEL[k]} disabled={ignored.includes(k)}>
              <option value="">All</option>
              {opts(k).map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
            </select></label>
        ))}
      </div>
      {active.length > 0 && (
        <div className="flex gap-2 flex-wrap mt-3 items-center">
          {active.map((k) => <button key={k} className="badge b-accent cursor-pointer !h-ctl-sm sm:!h-5" onClick={() => setFilter(k, '')} aria-label={`Remove ${FILTER_LABEL[k]} filter`}>{FILTER_LABEL[k]}: {filters[k]}<X size={12} aria-hidden /></button>)}
          <button className="btn btn-sm btn-ghost" onClick={clearFilters}>Clear all</button>
        </div>
      )}
      {ignored.length > 0 && <p className="caption mt-2">Not applied on this screen: {ignored.map((k) => FILTER_LABEL[k]).join(', ')}. Figures that depend on them are shown unfiltered and say so.</p>}
    </div>
  )
}
