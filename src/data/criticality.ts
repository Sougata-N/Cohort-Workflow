// Item 6: High / Medium / Low criticality score from material criticality AND equipment criticality, stockout risk,
// cover against lead time and shutdown use. Weights are assumed* (HZL to confirm). Rule-based.
import type { Material } from './types'

export interface MaintRow { equipment_id: string; equipment_criticality: string; material_id: string; planned_start_date: string }
export type Rank = 'VITAL' | 'ESSENTIAL' | 'DESIRABLE'
export const RANK_POINTS: Record<string, number> = { VITAL: 1, ESSENTIAL: 0.6, DESIRABLE: 0.2 }
export const WEIGHTS = { material: 30, equipment: 25, stockout: 20, cover: 15, shutdown: 10 } as const
export const BANDS = { high: 60, medium: 35 } as const

export interface EquipLink { top: Rank | null; equipment: number; orders: number }

/** Highest equipment criticality among the equipment whose maintenance orders list the material. */
export function equipmentLinks(rows: MaintRow[]): Map<string, EquipLink> {
  const out = new Map<string, { top: Rank | null; eq: Set<string>; orders: number }>()
  for (const r of rows) {
    if (!r.material_id) continue
    const e = out.get(r.material_id) ?? { top: null, eq: new Set<string>(), orders: 0 }
    e.eq.add(r.equipment_id); e.orders++
    if ((RANK_POINTS[r.equipment_criticality] ?? 0) > (e.top ? RANK_POINTS[e.top] : 0)) e.top = r.equipment_criticality as Rank
    out.set(r.material_id, e)
  }
  return new Map([...out].map(([k, v]) => [k, { top: v.top, equipment: v.eq.size, orders: v.orders }]))
}

export interface Scored {
  m: Material; equip: EquipLink | null; score: number; level: 'High' | 'Medium' | 'Low'
  parts: { material: number; equipment: number; stockout: number; cover: number; shutdown: number }
  coverDays: number | null; leadDays: number | null
}
const stockoutPoints = (m: Material) => (m.status_rule === 'CRITICAL_SHORTAGE' ? 1 : m.status_rule === 'UNDERSTOCK' ? 0.6 : 0)

export function scoreCriticality(mats: Material[], links: Map<string, EquipLink>): Scored[] {
  return mats.map((m): Scored => {
    const equip = links.get(m.material_id) ?? null
    const lead = m.planned_delivery_days, cover = m.days_on_hand
    const coverFrac = lead && cover != null ? (cover < lead ? 1 : cover < lead * 1.5 ? 0.5 : 0) : 0
    const parts = {
      material: WEIGHTS.material * (RANK_POINTS[m.criticality] ?? 0),
      equipment: WEIGHTS.equipment * (equip?.top ? RANK_POINTS[equip.top] : 0),
      stockout: WEIGHTS.stockout * stockoutPoints(m),
      cover: WEIGHTS.cover * coverFrac,
      shutdown: m.shutdown_material_flag === 'Y' ? WEIGHTS.shutdown : 0,
    }
    const score = Math.round(Object.values(parts).reduce((a, b) => a + b, 0))
    return { m, equip, score, level: (score >= BANDS.high ? 'High' : score >= BANDS.medium ? 'Medium' : 'Low') as Scored['level'], parts, coverDays: cover, leadDays: lead ?? null }
  }).sort((a, b) => b.score - a.score)
}
