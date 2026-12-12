// Typed models matching public/data/SCHEMA.md (v5). Only the fields the dashboard reads.
export type Uom = 'EA' | 'L' | 'SET'
export type Nullable<T> = T | null

export interface Material {
  material_id: string; material_description: string; material_type: 'ZSPR' | 'ZSPN'; material_group: string
  uom: Uom; criticality: 'VITAL' | 'ESSENTIAL' | 'DESIRABLE'; xyz_class: string; abc_class: string
  shutdown_material_flag: 'Y' | 'N'; insurance_spare_flag: 'Y' | 'N'; storage_location_id: string
  unit_cost_inr: number; available_qty: number; inventory_value_inr: number
  has_stock: boolean; in_totals: boolean; material_created_date: Nullable<string>; last_issue_date: Nullable<string>; idle_days: Nullable<number>
  idle_band_rule: string; idle_band_flag: Nullable<string>; status_rule: string; inventory_status_flag: Nullable<string>
  status_reason: Nullable<string>; obsolete_since_date: Nullable<string>; fy_obsolete_since: Nullable<string>
  safety_stock_plant: Nullable<number>; reorder_point_plant: Nullable<number>; max_stock_plant: Nullable<number>
  excess_qty: number; excess_value_inr: number; days_on_hand: Nullable<number>; doh_over_180: Nullable<string>
  trailing_12m_demand_qty: Nullable<number>; avg_daily_demand_2025_plant: Nullable<number>
  min_order_qty: Nullable<number>; order_multiple: Nullable<number>; planned_delivery_days: Nullable<number>
}
export interface Reorder {
  recommendation_id: string; as_of_date: string; material_id: string; uom: Uom; criticality: string
  idle_band_rule: string; status_rule: string; available_qty: number; open_pr_qty: number; open_po_qty: number
  safety_stock_qty: number; reorder_point_qty: number; max_stock_qty: number; min_order_qty: number; order_multiple: number
  recommended_pr_date: string; recommended_qty: number; estimated_value_inr: number; priority: string
  recommendation_reason: string; shutdown_id: Nullable<string>; shutdown_material_flag: string
}
export interface Pipeline { material_id: string; uom: Uom; open_po_lines: number; open_po_qty: number; open_po_value_inr: number; first_promised: string; last_promised: string; available_qty: number }
export interface OpenPo { po_number: string; po_item: number; pr_type: string; material_id: string; uom: Uom; supplier_id: string; promised_delivery_date: string; ordered_qty: number; open_qty: number; pipeline_value_inr: number; days_to_promised: number; overdue_at_asof: boolean }
export interface PurchaseReq {
  pr_number: string; pr_item: number; pr_type: string; shutdown_flag_by_type: string; material_id: string; uom: Uom
  request_date: string; approval_date: Nullable<string>; required_date: string; requested_qty: number; status: string
  fiscal_year: string; fy_half: string; value_inr: number; stock_plus_on_order_qty: Nullable<number>
}
export interface Shutdown { shutdown_id: string; planned_start_date: string; planned_end_date: string; status: string; materials: number; duration_days: number; fiscal_year: string }
export interface Category { material_group: string; business_category: string; mapping_status: string; uom: Uom }
export interface Kpi { snapshot_date: string; posting_month: string; fiscal_year: string; fiscal_month: number; kpi_code: string; kpi_value: number; kpi_uom: string }
export interface Budget {
  calendar_month: string; calendar_year: number; calendar_quarter: string; fiscal_year: string; material_type: string; material_group: string
  category_proposed: string; consumption_budget_inr: number; actual_consumption_inr: number; consumption_variance_inr: number
  pr_budget_inr: number; actual_pr_inr: number; pr_variance_inr: number
}
export interface PlanActual {
  calendar_month: string; fiscal_year: string; material_group: string; material_type: string; shutdown_driven: string
  plan_value_inr: number; actual_po_value_inr: number; actual_gr_value_inr: number; variance_inr: number; variance_pct: Nullable<number>
}
export interface RopChange { material_id: string; uom: Uom; change_date: string; old_reorder_point_qty: number; new_reorder_point_qty: number; change_pct: number; lead_time_days: number; change_reason: string }
export interface Requirement {
  material_id: string; plant_id: string; uom: Uom; horizon_end: string; horizon_label: string; material_type: string; idle_band_rule: string
  demand_basis: string; demand_type: Nullable<string>; reason: string; original_forecast_qty: number; adjusted_forecast_qty: number
  project_qty: number; maintenance_note: string; gross_requirement_qty: number; safety_stock_qty: number; stock_qty: number
  open_po_due_qty: number; net_requirement_qty: number; unit_cost_inr: number; gross_requirement_inr: number; net_requirement_inr: number
  lead_mean_days: Nullable<number>; lead_std_days: Nullable<number>; need_date: Nullable<string>; pr_date: Nullable<string>; pr_timing: Nullable<string>
}
export interface ForecastDay {
  material_id: string; plant_id: string; ds: string; uom: Uom; demand_type: string; method_used: string; shutdown_day: number
  original_qty: number; adjusted_qty: number; p10_qty: number; p90_qty: number; p10_adjusted_qty: number; p90_adjusted_qty: number
}
export interface HoldoutDay {
  material_id: string; ds: string; uom: Uom; demand_type: string; shutdown_day: number; actual_qty: number
  context_flow_model_qty: number; naive_qty: number; seasonal_naive_qty: number; chosen_qty: number; p10_qty: number; p90_qty: number
}
export interface AdjRow {
  period_kind: 'replay_2025' | 'forecast_2026'; material_id: string; uom: Uom; month: string; basis_deviation: Nullable<number>
  corrected: boolean; factor: number; original_qty: number; actual_qty: Nullable<number>; deviation: Nullable<number>
  adjusted_qty: number; gain_qty: Nullable<number>; gain_inr: Nullable<number>
}
export interface MetricRow { level: string; key: string; method: string; daily_mae: number; daily_wape: number; bias: number; monthly_wape: Nullable<number>; uom_note: string }
export interface Mismatch { kind: string; key: string; flag_or_source_value: string; rule_or_fact_value: string }
export interface StockMonth { snapshot_date: string; material_id: string; closing_qty: number; uom: Uom }
export interface ObsoleteRow { material_id: string; material_description: string; uom: Uom; obsolete_since_date: string; fy_obsolete_since: string; available_qty: number; inventory_value_inr: number }
export interface Project { project_id: string; project_name: string; material_id: string; uom: Uom; required_qty: number; required_date: string; value_inr: number }
export interface Initiative { initiative_id: string; initiative_name: string; material_id: string; effective_date: string; effect: string; inventory_value_impact_inr: number }
export interface WarehouseStock { storage_location_id: string; material_id: string; material_group: string; uom: Uom; available_qty: number; inventory_value_inr: number; category_proposed: string }
export interface Manifest {
  schema_version: string; generatedAt: string; as_of_date: string; data_label: string; disclaimer: string; source: string
  refresh: { schedule: string; last_refresh_ist: string; next_refresh_ist: string; scheduling: string }
  checks: Record<string, number | string>
}
export interface Dims {
  plant: { plant_id: string; plant_name: string }
  storage_locations: { storage_location_id: string; storage_location_code: string; storage_location_desc: string }[]
  pr_types: { pr_type: string; pr_type_desc: string; shutdown_flag: string }[]
}
