// Requisition workflow, kept in the browser (localStorage). Simulated - not connected: nothing is sent anywhere.
import { useCallback, useEffect, useState } from 'react'
import { downloadCsv } from './csv'

export const STAGES = ['Suggested', 'Under review', 'Approved', 'Rejected'] as const
export type Stage = (typeof STAGES)[number]
export interface HistoryItem { at: string; from: Stage | null; to: Stage; by: string; comment: string }
export interface PrDraft { id: string; material_id: string; uom: string; qty: number; value_inr: number; pr_date: string; pr_type: string; stage: Stage; history: HistoryItem[]; comments: { at: string; by: string; text: string }[] }

const KEY = 'hzl-pr-workflow-v1'
export const ROLES = ['Stores planner', 'Maintenance planner', 'Procurement lead', 'Plant manager'] as const
const read = (): Record<string, PrDraft> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }

export function transition(d: PrDraft, to: Stage, by: string, comment: string, now = new Date().toISOString()): PrDraft {
  if (d.stage === to) return d
  return { ...d, stage: to, history: [...d.history, { at: now, from: d.stage, to, by, comment }] }
}
export const addComment = (d: PrDraft, by: string, text: string, now = new Date().toISOString()): PrDraft => ({ ...d, comments: [...d.comments, { at: now, by, text }] })
export const newDraft = (s: Omit<PrDraft, 'stage' | 'history' | 'comments'>, now = new Date().toISOString()): PrDraft => ({ ...s, stage: 'Suggested', comments: [], history: [{ at: now, from: null, to: 'Suggested', by: 'Rule engine', comment: 'Suggested from reorder rule' }] })

export function useWorkflow() {
  const [store, setStore] = useState<Record<string, PrDraft>>(read)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* storage full or blocked */ } }, [store])
  const upsert = useCallback((d: PrDraft) => setStore((s) => ({ ...s, [d.id]: d })), [])
  const reset = useCallback(() => setStore({}), [])
  return { store, upsert, reset }
}

export function exportApproved(store: Record<string, PrDraft>) {
  const rows = Object.values(store).filter((d) => d.stage === 'Approved')
  downloadCsv('approved-requisitions-simulated', ['Material', 'UoM', 'Quantity', 'Value INR', 'PR date', 'PR type', 'Approved at', 'Approved by', 'Label'],
    rows.map((d) => { const h = d.history.at(-1)!; return [d.material_id, d.uom, d.qty, d.value_inr, d.pr_date, d.pr_type, h.at, h.by, 'Simulated - not connected'] }))
  return rows.length
}
