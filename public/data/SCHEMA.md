# Data schema v5

Source: Neon neondb.public via Context Flow (read-only). Plant HZL_DEMO_01, material types ZSPR and ZSPN only. As-of date 2025-12-31.
Simulated demo data. Items marked * are assumed - HZL to confirm. Exact SQL and sync ids are in docs/DATA_SQL.md (not served).

Conventions: every quantity row carries a `uom` (EA, L or SET); quantities are never added across units. Dates YYYY-MM-DD; missing values are `null`. 
Table files are `{meta..., columns:[...], rows:[[...]]}`. FY runs April-March; halves Apr-Sep and Oct-Mar.
Idle bands (days since last issue)*: Active 0-90, SM 91-180, NM 181-365, Obsolete >365. Overstock = available > 1.5 x max stock; excess = available - max stock, overstock only.
No-stock codes (no stock record and no movement) are kept in `materials.json` with `has_stock=false`, `in_totals=false` and are left out of every total.

| File | Purpose | Rows |
|---|---|---|
| budgets.json | Budget vs actual consumption and PR value by month, group and type (INR). | 572 |
| categories.json | Proposed business categories per material group (to confirm*). | 12 |
| consumption_daily.json | Daily net consumption (261 minus 262) per material, dense, 0 where none. | 134412 |
| dims.json | Reference data: plant, idle bands, rules, UoM by group, criticality, storage locations, PR types (with shutdown flag), supplier categories, fiscal months, proposed categories, equipment, suppliers. | 156 |
| goods_receipts.json | GR lines. | 1986 |
| initiatives.json | Listed initiatives with inventory value impact (simulated). | 9 |
| insurance_spares.json | Materials held as insurance spares. | 3 |
| inventory_summary.json | Stock position roll-ups (total, idle band, status, type, group, criticality, warehouse, insurance). Stock lines only. | 56 |
| kpis.json | Source KPI series by month-end 2022-2025 (simulated baseline). | 1046 |
| lead_times.json | Lead time mean and spread per material and supplier. | 770 |
| lead_times_po.json | PO-to-GR lead time per PO line. | 1886 |
| maintenance.json | Maintenance orders with material requirements and equipment criticality. | 1539 |
| materials.json | Material master with stock, rule-based idle band and status next to the source flags, plant-level parameters, excess, obsolete-since. No-stock codes marked. | 97 |
| mismatches.json | Source flag vs rule or fact disagreements; rules win. | 14 |
| obsolete_since.json | Obsolete materials with obsolete-since date and fiscal year. | 12 |
| open_pos.json | Open PO lines with promised dates (pipeline detail). | 59 |
| pipeline.json | Open PO pipeline per material, with snapshot on-order for comparison. | 43 |
| plan_vs_actual.json | Monthly plan vs PO vs GR value by group and type. Variance = Plan - PO. | 687 |
| projects.json | Project requirements and due dates (simulated). | 12 |
| purchase_orders.json | PO lines with promised date, ordered/received/open quantity. | 1938 |
| purchase_requisitions.json | PR lines with type, status, dates, shutdown flag by type and shutdown link. | 1978 |
| reorder.json | Source reorder recommendations as published (63 materials). | 63 |
| rop_history.json | Reorder point change history. | 151 |
| seasonality_index.json | Season index by group and calendar month (derived and manual override). | 144 |
| seasonality_monthly.json | Season, trend and expected level factors by group and month (2026 marked as forecast period). | 720 |
| shutdown_calendar.json | Daily shutdown flag 2022-01-01..2026-12-31 (2026 planned, known in advance). | 1826 |
| shutdown_materials.json | Planned material requirements per shutdown and equipment. | 172 |
| shutdowns.json | Shutdown events 2022-2026. | 10 |
| stock_monthly.json | Month-end stock snapshots per material 2022-2025. | 4416 |
| warehouse_stock.json | Stock by storage location and material at the as-of date. | 92 |

## budgets.json

Budget vs actual consumption and PR value by month, group and type (INR).

- Rows: 572
- Source tables: budget_consumption_pr

| Field | Type | Unit |
|---|---|---|
| calendar_month | string/date |  |
| calendar_year | number |  |
| calendar_quarter | string/date |  |
| fiscal_year | string/date |  |
| material_type | string/date |  |
| material_group | string/date |  |
| category_proposed | string/date |  |
| consumption_budget_inr | number | INR |
| actual_consumption_inr | number | INR |
| consumption_variance_inr | number | INR |
| pr_budget_inr | number | INR |
| actual_pr_inr | number | INR |
| pr_variance_inr | number | INR |

## categories.json

Proposed business categories per material group (to confirm*).

- Rows: 12
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| material_group | string/date |  |
| business_category | string/date |  |
| mapping_status | string/date |  |
| uom | string/date |  |

## consumption_daily.json

Daily net consumption (261 minus 262) per material, dense, 0 where none.

- Rows: 134412
- Source tables: fact_material_movement_part_001..003 (movement 261, 262)

| Field | Type | Unit |
|---|---|---|
| date | string/date | date |
| material_id | string/date |  |
| uom | string/date |  |
| issue_261 | number | uom of the row |
| return_262 | number | uom of the row |
| net_consumption | number | uom of the row |

## dims.json

Reference data: plant, idle bands, rules, UoM by group, criticality, storage locations, PR types (with shutdown flag), supplier categories, fiscal months, proposed categories, equipment, suppliers.

- Rows: 156
- Source tables: dim_plant, ref_* tables, dim_storage_location, dim_pr_type, category_map, dim_equipment, dim_supplier

## goods_receipts.json

GR lines.

- Rows: 1986
- Source tables: fact_goods_receipt

| Field | Type | Unit |
|---|---|---|
| gr_number | string/date |  |
| gr_item | number |  |
| po_number | string/date |  |
| po_item | number |  |
| material_id | string/date |  |
| uom | string/date |  |
| posting_date | string/date | date |
| received_qty | number | uom of the row |
| rejected_qty | number | uom of the row |
| status | string/date |  |

## initiatives.json

Listed initiatives with inventory value impact (simulated).

- Rows: 9
- Source tables: fact_hzl_initiative

| Field | Type | Unit |
|---|---|---|
| initiative_id | string/date |  |
| initiative_name | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| effective_date | string/date | date |
| effect | string/date |  |
| inventory_value_impact_inr | number | INR |
| data_origin | string/date |  |

## insurance_spares.json

Materials held as insurance spares.

- Rows: 3
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| material_description | string/date |  |
| uom | string/date |  |
| criticality | string/date |  |
| storage_location_id | string/date |  |
| available_qty | number | uom of the row |
| inventory_value_inr | number | INR |
| safety_stock_plant | number |  |
| reorder_point_plant | number |  |
| idle_band_rule | string/date |  |
| status_rule | string/date |  |

## inventory_summary.json

Stock position roll-ups (total, idle band, status, type, group, criticality, warehouse, insurance). Stock lines only.

- Rows: 56
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| dimension | string/date |  |
| key | string/date |  |
| uom | string/date |  |
| materials | number |  |
| qty | number | uom of the row |
| value_inr | number | INR |
| excess_qty | number | uom of the row |
| excess_value_inr | number | INR |

## kpis.json

Source KPI series by month-end 2022-2025 (simulated baseline).

- Rows: 1046
- Source tables: inventory_kpi_monthly

| Field | Type | Unit |
|---|---|---|
| snapshot_date | string/date | date |
| posting_month | string/date |  |
| fiscal_year | string/date |  |
| fiscal_month | number |  |
| kpi_code | string/date |  |
| kpi_value | number |  |
| kpi_uom | string/date |  |
| scenario_label | string/date |  |

## lead_times.json

Lead time mean and spread per material and supplier.

- Rows: 770
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| supplier_id | string/date |  |
| po_count | number |  |
| lead_mean_days | number | days |
| lead_std_days | number | days |
| lead_min_days | number | days |
| lead_median_days | number | days |
| lead_max_days | number | days |
| planned_delivery_days | number | days |
| supplier_category | string/date |  |
| supplier_standard_lead_days | number | days |

## lead_times_po.json

PO-to-GR lead time per PO line.

- Rows: 1886
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| po_number | string/date |  |
| po_item | number |  |
| material_id | string/date |  |
| supplier_id | string/date |  |
| po_date | string/date | date |
| first_gr | string/date | date |
| last_gr | string/date | date |
| lead_days | number | days |
| lead_days_last | number |  |
| promised_days | number | days |
| late_days | number | days |

## maintenance.json

Maintenance orders with material requirements and equipment criticality.

- Rows: 1539
- Source tables: dim_maintenance_order, fact_maintenance_requirement, dim_equipment

| Field | Type | Unit |
|---|---|---|
| maintenance_order_id | string/date |  |
| equipment_id | string/date |  |
| equipment_type | string/date |  |
| equipment_criticality | string/date |  |
| maintenance_type | string/date |  |
| planned_start_date | string/date | date |
| planned_end_date | string/date | date |
| requirement_date | string/date | date |
| priority | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| required_qty | number | uom of the row |
| pr_type | string/date |  |
| status | string/date |  |
| planned_month | string/date |  |

## materials.json

Material master with stock, rule-based idle band and status next to the source flags, plant-level parameters, excess, obsolete-since. No-stock codes marked.

- Rows: 97
- Source tables: dim_material, inventory_classification, material_plant_classification, ref_material_group, fact_material_movement parts (last issue)

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| material_description | string/date |  |
| material_type | string/date |  |
| material_group | string/date |  |
| material_subgroup | string/date |  |
| uom | string/date |  |
| criticality | string/date |  |
| abc_class | string/date |  |
| xyz_class | string/date |  |
| demand_class | string/date |  |
| forecast_method | string/date |  |
| shutdown_material_flag | string/date |  |
| repairable_flag | string/date |  |
| insurance_spare_flag | string/date |  |
| storage_location_id | string/date |  |
| unit_cost_inr | number | INR |
| available_qty | number | uom of the row |
| inventory_value_inr | number | INR |
| has_stock | boolean |  |
| in_totals | boolean |  |
| first_use_date | string/date | date |
| material_created_date | string/date | date |
| last_issue_date | string/date | date |
| idle_days | number | days |
| idle_band_rule | string/date |  |
| idle_band_flag | string/date |  |
| movement_class_flag | string/date |  |
| obsolete_since_date | string/date | date |
| fy_obsolete_since | string/date |  |
| inventory_status_flag | string/date |  |
| status_rule | string/date |  |
| status_reason | string/date |  |
| safety_stock_plant | number |  |
| reorder_point_plant | number |  |
| max_stock_plant | number |  |
| plant_param_source | string/date |  |
| excess_qty | number | uom of the row |
| excess_value_inr | number | INR |
| days_on_hand | number | days |
| doh_over_180 | string/date |  |
| trailing_12m_demand_qty | number | uom of the row |
| avg_daily_demand_2025_plant | number |  |
| min_order_qty | number | uom of the row |
| order_multiple | number |  |
| planned_delivery_days | number | days |
| shelf_life_days | number | days |

## mismatches.json

Source flag vs rule or fact disagreements; rules win.

- Rows: 14
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| kind | string/date |  |
| key | string/date |  |
| flag_or_source_value | string/date |  |
| rule_or_fact_value | string/date |  |

## obsolete_since.json

Obsolete materials with obsolete-since date and fiscal year.

- Rows: 12
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| material_description | string/date |  |
| uom | string/date |  |
| last_issue_date | string/date | date |
| idle_days | number | days |
| obsolete_since_date | string/date | date |
| fy_obsolete_since | string/date |  |
| available_qty | number | uom of the row |
| inventory_value_inr | number | INR |
| idle_band_rule | string/date |  |
| idle_band_flag | string/date |  |

## open_pos.json

Open PO lines with promised dates (pipeline detail).

- Rows: 59
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| po_number | string/date |  |
| po_item | number |  |
| pr_number | string/date |  |
| pr_type | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| supplier_id | string/date |  |
| po_date | string/date | date |
| promised_delivery_date | string/date | date |
| status | string/date |  |
| expedited_flag | string/date |  |
| ordered_qty | number | uom of the row |
| received_qty | number | uom of the row |
| open_qty | number | uom of the row |
| unit_price_inr | number | INR |
| pipeline_value_inr | number | INR |
| days_to_promised | number | days |
| overdue_at_asof | boolean |  |

## pipeline.json

Open PO pipeline per material, with snapshot on-order for comparison.

- Rows: 43
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| uom | string/date |  |
| open_po_lines | number |  |
| open_po_qty | number | uom of the row |
| open_po_value_inr | number | INR |
| first_promised | string/date |  |
| last_promised | string/date |  |
| available_qty | number | uom of the row |
| idle_band_rule | string/date |  |
| status_rule | string/date |  |
| in_transit_qty | number | uom of the row |
| snapshot_on_order_qty | number | uom of the row |

## plan_vs_actual.json

Monthly plan vs PO vs GR value by group and type. Variance = Plan - PO.

- Rows: 687
- Source tables: business_plan_vs_actual

| Field | Type | Unit |
|---|---|---|
| calendar_month | string/date |  |
| fiscal_year | string/date |  |
| material_group | string/date |  |
| material_type | string/date |  |
| shutdown_driven | string/date |  |
| plan_basis_value_inr | number | INR |
| manual_override_inr | string/date | INR |
| plan_value_inr | number | INR |
| actual_po_value_inr | number | INR |
| actual_gr_value_inr | number | INR |
| variance_inr | number | INR |
| variance_pct | number | % |

## projects.json

Project requirements and due dates (simulated).

- Rows: 12
- Source tables: fact_project_requirement

| Field | Type | Unit |
|---|---|---|
| project_id | string/date |  |
| project_name | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| required_qty | number | uom of the row |
| required_date | string/date | date |
| value_inr | number | INR |
| data_origin | string/date |  |

## purchase_orders.json

PO lines with promised date, ordered/received/open quantity.

- Rows: 1938
- Source tables: fact_purchase_order, fact_goods_receipt

| Field | Type | Unit |
|---|---|---|
| po_number | string/date |  |
| po_item | number |  |
| pr_number | string/date |  |
| pr_item | number |  |
| pr_type | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| supplier_id | string/date |  |
| po_date | string/date | date |
| promised_delivery_date | string/date | date |
| status | string/date |  |
| expedited_flag | string/date |  |
| ordered_qty | number | uom of the row |
| received_qty | number | uom of the row |
| rejected_qty | number | uom of the row |
| open_qty | number | uom of the row |
| unit_price_inr | number | INR |
| value_inr | number | INR |
| first_gr | string/date | date |
| last_gr | string/date | date |
| gr_count | number |  |

## purchase_requisitions.json

PR lines with type, status, dates, shutdown flag by type and shutdown link.

- Rows: 1978
- Source tables: fact_purchase_requisition, dim_pr_type, fact_purchase_requisition_v2

| Field | Type | Unit |
|---|---|---|
| pr_number | string/date |  |
| pr_item | number |  |
| pr_type | string/date |  |
| pr_type_desc | string/date |  |
| shutdown_flag_by_type | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| request_date | string/date | date |
| approval_date | string/date | date |
| required_date | string/date | date |
| requested_qty | number | uom of the row |
| approved_qty | number | uom of the row |
| priority | string/date |  |
| status | string/date |  |
| shutdown_ref | string/date |  |
| shutdown_ref_basis | string/date |  |
| stock_plus_on_order_qty | number | uom of the row |
| reorder_point_at_request | number |  |
| fiscal_year | string/date |  |
| fy_half | string/date |  |
| value_inr | number | INR |

## reorder.json

Source reorder recommendations as published (63 materials).

- Rows: 63
- Source tables: reorder_recommendation

| Field | Type | Unit |
|---|---|---|
| recommendation_id | string/date |  |
| as_of_date | string/date | date |
| material_id | string/date |  |
| uom | string/date |  |
| criticality | string/date |  |
| idle_band_rule | string/date |  |
| status_rule | string/date |  |
| available_qty | number | uom of the row |
| open_pr_qty | number | uom of the row |
| open_po_qty | number | uom of the row |
| safety_stock_qty | number | uom of the row |
| reorder_point_qty | number | uom of the row |
| max_stock_qty | number | uom of the row |
| min_order_qty | number | uom of the row |
| order_multiple | number |  |
| recommended_pr_date | string/date | date |
| recommended_qty | number | uom of the row |
| estimated_value_inr | number | INR |
| priority | string/date |  |
| recommendation_reason | string/date |  |
| shutdown_id | string/date |  |
| shutdown_material_flag | string/date |  |

## rop_history.json

Reorder point change history.

- Rows: 151
- Source tables: fact_rop_change_history

| Field | Type | Unit |
|---|---|---|
| material_id | string/date |  |
| uom | string/date |  |
| change_date | string/date | date |
| mrp_type | string/date |  |
| old_reorder_point_qty | number | uom of the row |
| new_reorder_point_qty | number | uom of the row |
| change_pct | number | % |
| avg_daily_demand_at_change | number |  |
| lead_time_days | number | days |
| change_reason | string/date |  |

## seasonality_index.json

Season index by group and calendar month (derived and manual override).

- Rows: 144
- Source tables: seasonality_input

| Field | Type | Unit |
|---|---|---|
| material_group | string/date |  |
| calendar_month_no | number |  |
| season_index_derived | number |  |
| manual_override_index | string/date |  |
| basis | string/date |  |

## seasonality_monthly.json

Season, trend and expected level factors by group and month (2026 marked as forecast period).

- Rows: 720
- Source tables: seasonality_monthly

| Field | Type | Unit |
|---|---|---|
| material_group | string/date |  |
| calendar_month | string/date |  |
| calendar_month_no | number |  |
| season_factor | number |  |
| trend_factor | number |  |
| expected_level_factor | number |  |
| is_forecast_period | string/date |  |

## shutdown_calendar.json

Daily shutdown flag 2022-01-01..2026-12-31 (2026 planned, known in advance).

- Rows: 1826
- Source tables: dim_shutdown_event

| Field | Type | Unit |
|---|---|---|
| date | string/date | date |
| shutdown_day | number |  |
| shutdown_id | string/date |  |

## shutdown_materials.json

Planned material requirements per shutdown and equipment.

- Rows: 172
- Source tables: fact_shutdown_schedule

| Field | Type | Unit |
|---|---|---|
| shutdown_id | string/date |  |
| planned_start_date | string/date | date |
| planned_end_date | string/date | date |
| status | string/date |  |
| equipment_id | string/date |  |
| material_id | string/date |  |
| uom | string/date |  |
| required_qty | number | uom of the row |

## shutdowns.json

Shutdown events 2022-2026.

- Rows: 10
- Source tables: dim_shutdown_event, fact_shutdown_schedule

| Field | Type | Unit |
|---|---|---|
| shutdown_id | string/date |  |
| planned_start_date | string/date | date |
| planned_end_date | string/date | date |
| status | string/date |  |
| materials | number |  |
| lines | number |  |
| duration_days | number | days |
| fiscal_year | string/date |  |

## stock_monthly.json

Month-end stock snapshots per material 2022-2025.

- Rows: 4416
- Source tables: fact_inventory_snapshot_part_001..004

| Field | Type | Unit |
|---|---|---|
| snapshot_date | string/date | date |
| material_id | string/date |  |
| closing_qty | number | uom of the row |
| blocked_qty | number | uom of the row |
| quality_inspection_qty | number | uom of the row |
| reserved_qty | number | uom of the row |
| in_transit_qty | number | uom of the row |
| on_order_qty | number | uom of the row |
| backorder_qty | number | uom of the row |
| demand_qty | number | uom of the row |
| uom | string/date |  |

## warehouse_stock.json

Stock by storage location and material at the as-of date.

- Rows: 92
- Source tables: derived from other published files

| Field | Type | Unit |
|---|---|---|
| storage_location_id | string/date |  |
| material_id | string/date |  |
| material_group | string/date |  |
| material_type | string/date |  |
| criticality | string/date |  |
| uom | string/date |  |
| available_qty | number | uom of the row |
| unit_cost_inr | number | INR |
| inventory_value_inr | number | INR |
| category_proposed | string/date |  |

## Caveats

- Plant-level safety stock and max stock: taken from the reorder recommendation (63 materials), else parsed from the status reason, else half of the all-plants master value* (observed ratio 2.0 on 63 materials).
- `inventory_status_flag` is the source flag; `status_rule` applies the briefed rules (VITAL below safety stock = CRITICAL_SHORTAGE*). Differences are in `mismatches.json`.
- Source flags that disagree with the facts are reported, not silently fixed: ZSPR PR (Partly shutdown-driven) without any shutdown link: 1, inventory status: 1, no-stock material carries class flag: 5, open PO qty (PO less GR) differs from snapshot on_order_qty: 7.
- `test_case_labels` is simulated and scoring-only; it is kept in `scoring/`, outside the served folder.
- Push, mail and HZL environment features are "Simulated - not connected".
- Refresh 06:00 IST daily* is planned, not scheduled (see manifest.json).

## T2 forecast files

All quantity rows carry `uom`. Predictions and backtests are labelled; nothing here is a rule-based result. Source: Neon neondb.public via Context Flow (experiment 6b1d1f05d15d95afbf8a7bd0) plus scripts/t2_*.py.

| File | Purpose | Rows |
|---|---|---|
| forecast.json | Daily 2026 net-consumption forecast per material and plant: original and adjusted, with recalibrated P10-P90 (prediction). | 27740 |
| forecast_holdout.json | 2025 backtest (train 2022-2024): actual vs Context Flow model, naive, seasonal naive, mean rate, Croston/SBA and chosen method; band coverage flags. | 27740 |
| forecast_adjustment.json | Monthly deviation correction: Oct-Dec 2025 replay (original/actual/deviation/adjusted/gain) and 2026 original vs adjusted with corrections listed. | 1140 |
| requirement_forecast.json | Gross/net requirement per material and plant to 31 Mar, 30 Jun, 31 Dec 2026 with safety stock, lead time, PR date and INR (projection). | 291 |
| forecast_metrics.json | Backtest metrics per demand type, group, XYZ, material, shutdown day and 90/180/365-day window vs baselines. | 545 |
| series_classification.json | Demand type per series, classified on 2022-2024 training data only. | 76 |

### forecast.json
material_id, plant_id, ds (YYYY-MM-DD), uom, demand_type, method_used, shutdown_day (0/1), context_flow_model_qty, original_qty, adjusted_qty, p10_qty, p90_qty, p10_adjusted_qty, p90_adjusted_qty (qty in uom per day). Grain: material x plant x day. Caveat: P10-P90 rebuilt from 2025 backtest errors (P8-P92 offsets) because the Context Flow band covered 97.9% (too wide); out-of-sample coverage 76.4%.

### forecast_holdout.json
material_id, plant_id, ds, uom, demand_type, material_group, xyz_class, shutdown_day, method_used, actual_qty, context_flow_model_qty, naive_qty, seasonal_naive_qty, mean_rate_qty, croston_sba_qty, chosen_qty, p10_qty, p90_qty, cf_band_covered, recal_band_covered. Grain: material x plant x day 2025. BACKTEST. Evaluation actuals are net consumption, not test_case_labels.

### forecast_adjustment.json
period_kind (replay_2025|forecast_2026), material_id, plant_id, uom, month, basis_month, basis_deviation, corrected, factor, original_qty, actual_qty, deviation, adjusted_qty, gain_qty, gain_inr. Grain: material x month. Only Jan 2026 can be corrected (no 2026 actuals at the as-of date).

### requirement_forecast.json
material_id, plant_id, uom, horizon_end, material_type, idle_band_rule, demand_basis, demand_type, reason, original/adjusted_forecast_qty, project_qty, gross_requirement_qty, safety_stock_qty, stock_qty, open_po_due_qty, net_requirement_qty, unit_cost_inr, gross/net_requirement_inr, lead_mean_days, lead_std_days, lead_po_n, need_date, pr_date, pr_timing. Grain: material x plant x horizon (cumulative from 2026-01-01). Caveat: SS uses a 95% service level*; quantities in different units are never summed.

### forecast_metrics.json
level, key, method, daily_mae, daily_wape, bias, monthly_wape. Ratios. BACKTEST on 2025.

### series_classification.json
demand_type, zero_share, adi, cv2, monthly_cv, y1_over_y0, material_id, plant_id, method_used, classified_on. Grain: series.
