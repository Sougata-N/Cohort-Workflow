import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAsync, loadJson, loadTable } from './loader'
import { parseFilters, scopeMaterials, materialIds, withFilter, EMPTY_FILTERS, type Filters, type FilterKey } from './filters'
import type { Material, Category, Pipeline, Shutdown, Manifest, Dims } from './types'
import { ErrorState, Skeleton } from '../components/ui'

interface Core { manifest: Manifest; dims: Dims; materials: Material[]; categories: Category[]; pipeline: Pipeline[]; shutdowns: Shutdown[] }
interface Ctx extends Core {
  filters: Filters
  setFilter: (k: FilterKey, v: string) => void
  clearFilters: () => void
  scoped: Material[]          // in-totals materials matching the filters
  ids: Set<string>
  asOf: string
}
const C = createContext<Ctx | null>(null)
export const useData = () => { const c = useContext(C); if (!c) throw new Error('useData outside DataProvider'); return c }

export function DataProvider({ children }: { children: ReactNode }) {
  const [params, setParams] = useSearchParams()
  const load = useAsync<Core>(async () => {
    const [manifest, dims, materials, categories, pipeline, shutdowns] = await Promise.all([
      loadJson<Manifest>('manifest.json'), loadJson<Dims>('dims.json'), loadTable<Material>('materials.json'),
      loadTable<Category>('categories.json'), loadTable<Pipeline>('pipeline.json'), loadTable<Shutdown>('shutdowns.json'),
    ])
    return { manifest, dims, materials, categories, pipeline, shutdowns }
  }, [])
  const filters = useMemo(() => parseFilters(params), [params])
  const value = useMemo<Ctx | null>(() => {
    if (!load.data) return null
    const scoped = scopeMaterials(load.data.materials, filters, load.data.categories)
    return {
      ...load.data, filters, scoped, ids: materialIds(scoped), asOf: load.data.manifest.as_of_date,
      setFilter: (k, v) => setParams((p) => {
        const next = withFilter(parseFilters(p), k, v), q = new URLSearchParams(p)
        for (const key of Object.keys(next) as FilterKey[]) next[key] ? q.set(key, next[key]) : q.delete(key)
        return q
      }, { replace: true }),
      clearFilters: () => setParams((p) => { const q = new URLSearchParams(p); for (const k of Object.keys(EMPTY_FILTERS)) q.delete(k); return q }, { replace: true }),
    }
  }, [load.data, filters, setParams])
  if (load.status === 'error') return <div className="p-6"><ErrorState error={load.error ?? ''} retry={load.retry} /></div>
  if (!value) return <div className="p-6 max-w-content mx-auto"><Skeleton rows={8} /></div>
  return <C.Provider value={value}>{children}</C.Provider>
}
