// One loader. Every path is relative to the app base URL, so the same build runs on GitHub Pages,
// a local preview or any sub-path. Reads only public/data/ (served as <base>/data/).
import { useEffect, useState } from 'react'

export const dataUrl = (name: string) => `${import.meta.env.BASE_URL}data/${name}`

const cache = new Map<string, Promise<unknown>>()

export function loadJson<T = unknown>(name: string): Promise<T> {
  if (!cache.has(name)) {
    const p = fetch(dataUrl(name)).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`)
      return r.json()
    })
    p.catch(() => cache.delete(name))
    cache.set(name, p)
  }
  return cache.get(name) as Promise<T>
}

interface RawTable { columns: string[]; rows: unknown[][]; [k: string]: unknown }

/** Table files are {meta, columns, rows:[[...]]}; return rows as typed objects. */
export async function loadTable<T>(name: string): Promise<T[]> {
  const raw = await loadJson<RawTable>(name)
  const cols = raw.columns
  return raw.rows.map((r) => {
    const o: Record<string, unknown> = {}
    for (let i = 0; i < cols.length; i++) o[cols[i]] = r[i]
    return o as T
  })
}

export async function loadMeta(name: string): Promise<Record<string, unknown>> {
  const { columns: _c, rows: _r, ...meta } = await loadJson<RawTable>(name)
  return meta
}

export type Load<T> = { status: 'loading' | 'ready' | 'error'; data: T | null; error: string | null; retry: () => void }

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): Load<T> {
  const [state, setState] = useState<{ status: Load<T>['status']; data: T | null; error: string | null }>({ status: 'loading', data: null, error: null })
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, status: 'loading' }))
    fn().then(
      (data) => live && setState({ status: 'ready', data, error: null }),
      (e) => live && setState({ status: 'error', data: null, error: String(e?.message ?? e) }),
    )
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return { ...state, retry: () => { cache.clear(); setN((x) => x + 1) } }
}

export const useTable = <T,>(name: string) => useAsync(() => loadTable<T>(name), [name])
export const useJson = <T,>(name: string) => useAsync(() => loadJson<T>(name), [name])

export function useTables<T extends Record<string, unknown>>(names: { [K in keyof T]: string }): Load<T> {
  const keys = Object.keys(names) as (keyof T)[]
  return useAsync(async () => {
    const out = await Promise.all(keys.map((k) => loadTable(names[k])))
    return Object.fromEntries(keys.map((k, i) => [k, out[i]])) as T
  }, [keys.map((k) => names[k]).join('|')])
}
