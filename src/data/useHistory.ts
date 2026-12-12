// Loads the daily issues and month-end stock once and derives the month-end idle history per material.
import { useMemo } from 'react'
import { useData } from './context'
import { useTable } from './loader'
import type { StockMonth } from './types'
import { issueIndex, monthlyByMaterial, type IssueDay } from './idleHistory'

export function useIdleHistory() {
  const { materials } = useData()
  const cons = useTable<IssueDay>('consumption_daily.json'), stock = useTable<StockMonth>('stock_monthly.json')
  const mats = useMemo(() => materials.filter((m) => m.in_totals), [materials])
  const idx = useMemo(() => (cons.data ? issueIndex(cons.data) : null), [cons.data])
  const monthly = useMemo(() => {
    if (!idx || !stock.data) return null
    return monthlyByMaterial(stock.data, mats, idx, new Map(mats.map((m) => [m.material_id, m.material_created_date])))
  }, [idx, stock.data, mats])
  const error = cons.error ?? stock.error
  return { mats, idx, monthly, loading: !error && !monthly, error, retry: () => { cons.retry(); stock.retry() } }
}
