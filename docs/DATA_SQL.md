# Data SQL and sync ids (not served)

Source: Neon neondb.public via Context Flow. Every statement is read-only and filtered to plant HZL_DEMO_01 and material types ZSPR/ZSPN; no other plant and no all-plants rows are selected.
Each dataset was previewed with query_preview, then synced with a fresh sync in this run. Downloads go to raw/ (git-ignored).

## Syncs

| Dataset | Sync id | Asset id | Rows |
|---|---|---|---|
| data_dictionary | 9436c4af-cfd6-4f7f-a4b9-deb690bf992d | 6b1d18bbaab5ca26541842df | 411 |
| materials | 102ca468-3bed-470e-9726-181cf06a9726 | 6b1d19eaaab5ca26541842e0 | 97 |
| consumption | 2d61305d-cd00-47bd-8150-1152c7f7499a | 6b1d1a02aab5ca26541842e1 | 119409 |
| stock_monthly | 343cb940-5344-4c4a-a949-4ef6f7f68ca2 | 6b1d1a16aab5ca26541842e2 | 4416 |
| requisitions | 34080542-39ea-4665-ba83-0a3620214161 | 6b1d1a27aab5ca26541842e3 | 1978 |
| purchase_orders | e0ccc1b8-e750-45c7-9ac9-faac2bd0e687 | 6b1d1a3aaab5ca26541842e4 | 1938 |
| goods_receipts | e0e1bf99-f54f-4528-830f-b15c916488c7 | 6b1d1a49aab5ca26541842e5 | 1986 |
| suppliers | 3c473ece-4c4d-45bb-a0c6-6dcea53f3043 | 6b1d1a56aab5ca26541842e6 | 48 |
| shutdowns | 4f2a328a-190f-4c4a-94d2-a6c6ac4642b3 | 6b1d1a63aab5ca26541842e7 | 172 |
| maintenance | 40ee7786-d3b9-412e-ac50-c1a899692e74 | 6b1d1a6eaab5ca26541842e8 | 1539 |
| equipment | 95adbf60-a5c8-4ccc-8170-dae0750a06bf | 6b1d1a80aab5ca26541842e9 | 24 |
| smalltables | dd576c43-5ec7-4e60-bcc3-d6cb3045ad66 | 6b1d1aa1aab5ca26541842ea | 3558 |

The `smalltables` sync returns many small tables as (kind, JSON payload) rows; see its query below (rows per kind are in scripts/queries.py as separate statements, combined into one UNION ALL for the sync).

## Statements

### materials
```sql
SELECT m.material_id, m.material_description, m.material_type, m.material_group, m.material_subgroup, g.base_uom, m.unit_cost_inr, m.criticality, m.abc_class, m.xyz_class, m.nm_sm_class, m.shutdown_material_flag, m.repairable_flag, m.shelf_life_days, m.min_order_qty, m.order_multiple, m.planned_delivery_days, m.avg_daily_demand, m.demand_stddev_daily, m.safety_stock_qty, m.reorder_point_qty, m.max_stock_qty, m.last_consumption_date, m.as_of_date, m.active_flag, m.demand_class, m.forecast_method, m.first_use_date, m.material_created_date, m.obsolete_since_date, m.insurance_spare_flag, c.storage_location_id, c.available_qty, c.inventory_value_inr, c.days_since_last_consumption, c.days_on_hand, c.movement_class, c.inventory_status, c.status_reason, c.trailing_12m_demand_qty, mp.demand_class AS plant_demand_class, mp.shutdown_material_flag_plant, mp.movement_class AS plant_movement_class FROM public.dim_material m LEFT JOIN public.ref_material_group g ON g.material_group=m.material_group LEFT JOIN public.inventory_classification c ON c.material_id=m.material_id AND c.plant_id='HZL_DEMO_01' LEFT JOIN public.material_plant_classification mp ON mp.material_id=m.material_id AND mp.plant_id='HZL_DEMO_01' WHERE m.material_type IN ('ZSPR','ZSPN') ORDER BY m.material_id
```

### consumption
```sql
SELECT v.posting_date, v.material_id, SUM(CASE WHEN v.movement_type::text='261' THEN v.quantity ELSE 0 END) AS issue_261_qty, SUM(CASE WHEN v.movement_type::text='262' THEN v.quantity ELSE 0 END) AS return_262_qty, SUM(CASE WHEN v.movement_type::text='261' THEN v.quantity WHEN v.movement_type::text='262' THEN -v.quantity ELSE 0 END) AS net_consumption_qty FROM (SELECT * FROM public.fact_material_movement_part_001 UNION ALL SELECT * FROM public.fact_material_movement_part_002 UNION ALL SELECT * FROM public.fact_material_movement_part_003) v JOIN public.dim_material m ON m.material_id=v.material_id WHERE v.plant_id='HZL_DEMO_01' AND v.movement_type::text IN ('261','262') AND m.material_type IN ('ZSPR','ZSPN') GROUP BY v.posting_date, v.material_id
```

### stock_monthly
```sql
SELECT s.snapshot_date, s.material_id, s.closing_qty, s.blocked_qty, s.quality_inspection_qty, s.reserved_qty, s.in_transit_qty, s.on_order_qty, s.backorder_qty, s.demand_qty FROM (SELECT * FROM public.fact_inventory_snapshot_part_001 UNION ALL SELECT * FROM public.fact_inventory_snapshot_part_002 UNION ALL SELECT * FROM public.fact_inventory_snapshot_part_003 UNION ALL SELECT * FROM public.fact_inventory_snapshot_part_004) s JOIN public.dim_material m ON m.material_id=s.material_id WHERE s.plant_id='HZL_DEMO_01' AND m.material_type IN ('ZSPR','ZSPN')
```

### requisitions
```sql
SELECT r.pr_number, r.pr_item, r.pr_type, t.pr_type_desc, t.shutdown_driven AS pr_type_shutdown_driven, r.material_id, r.request_date, r.approval_date, r.required_date, r.requested_qty, r.approved_qty, r.priority, r.status, r.shutdown_id, v.shutdown_id_inferred, r.stock_plus_on_order_qty, r.reorder_point_at_request FROM public.fact_purchase_requisition r JOIN public.dim_material m ON m.material_id=r.material_id LEFT JOIN public.dim_pr_type t ON t.pr_type=r.pr_type LEFT JOIN (SELECT pr_number, max(shutdown_id_inferred) AS shutdown_id_inferred FROM public.fact_purchase_requisition_v2 GROUP BY pr_number) v ON v.pr_number=r.pr_number WHERE r.plant_id='HZL_DEMO_01' AND m.material_type IN ('ZSPR','ZSPN')
```

### purchase_orders
```sql
SELECT p.po_number, p.po_item, p.pr_number, p.pr_item, r.material_id, p.supplier_id, p.po_date, p.promised_delivery_date, p.unit_price_inr, p.status, p.expedited_flag, r.approved_qty AS ordered_qty, r.pr_type FROM public.fact_purchase_order p JOIN public.fact_purchase_requisition r ON r.pr_number=p.pr_number AND r.pr_item=p.pr_item JOIN public.dim_material m ON m.material_id=r.material_id WHERE r.plant_id='HZL_DEMO_01' AND m.material_type IN ('ZSPR','ZSPN')
```

### goods_receipts
```sql
SELECT g.gr_number, g.gr_item, g.po_number, g.po_item, r.material_id, g.posting_date, g.received_qty, g.rejected_qty, g.status FROM public.fact_goods_receipt g JOIN public.fact_purchase_order p ON p.po_number=g.po_number AND p.po_item=g.po_item JOIN public.fact_purchase_requisition r ON r.pr_number=p.pr_number AND r.pr_item=p.pr_item JOIN public.dim_material m ON m.material_id=r.material_id WHERE r.plant_id='HZL_DEMO_01' AND m.material_type IN ('ZSPR','ZSPN')
```

### suppliers
```sql
SELECT supplier_id, supplier_category, region, standard_lead_time_days, on_time_delivery_rate, quality_acceptance_rate, active_flag FROM public.dim_supplier
```

### shutdowns
```sql
SELECT e.shutdown_id, e.plant_id, e.planned_start_date, e.planned_end_date, e.status, s.material_id, s.equipment_id, s.required_qty FROM public.dim_shutdown_event e LEFT JOIN (SELECT x.shutdown_id, x.material_id, x.equipment_id, x.required_qty FROM public.fact_shutdown_schedule x JOIN public.dim_equipment q ON q.equipment_id=x.equipment_id WHERE q.plant_id='HZL_DEMO_01') s ON s.shutdown_id=e.shutdown_id WHERE e.plant_id='HZL_DEMO_01'
```

### maintenance
```sql
SELECT o.maintenance_order_id, o.equipment_id, e.equipment_type, e.criticality AS equipment_criticality, o.maintenance_type, o.planned_start_date, o.planned_end_date, o.requirement_date, o.priority, f.material_id, f.required_qty, f.pr_type, f.status, f.planned_month FROM public.dim_maintenance_order o JOIN public.dim_equipment e ON e.equipment_id=o.equipment_id LEFT JOIN public.fact_maintenance_requirement f ON f.maintenance_order_id=o.maintenance_order_id WHERE e.plant_id='HZL_DEMO_01'
```

### equipment
```sql
SELECT equipment_id, plant_id, equipment_type, criticality, commission_date, active_flag FROM public.dim_equipment WHERE plant_id='HZL_DEMO_01'
```

### budget
```sql
SELECT calendar_month, plant_id, material_group, material_type, consumption_budget_inr, actual_consumption_inr, pr_budget_inr, actual_pr_inr, data_origin FROM public.budget_consumption_pr WHERE plant_id='HZL_DEMO_01' AND material_type IN ('ZSPR','ZSPN')
```

### plan_vs_actual
```sql
SELECT calendar_month, plant_id, material_group, material_type, shutdown_driven, plan_basis_value_inr, manual_override_inr, plan_value_inr, actual_po_value_inr, actual_gr_value_inr, variance_inr, variance_pct FROM public.business_plan_vs_actual WHERE plant_id='HZL_DEMO_01' AND material_type IN ('ZSPR','ZSPN')
```

### rop_history
```sql
SELECT h.material_id, h.plant_id, h.change_date, h.mrp_type, h.old_reorder_point_qty, h.new_reorder_point_qty, h.avg_daily_demand_at_change, h.lead_time_days, h.change_reason, h.data_origin FROM public.fact_rop_change_history h JOIN public.dim_material m ON m.material_id=h.material_id WHERE h.plant_id='HZL_DEMO_01' AND m.material_type IN ('ZSPR','ZSPN')
```

### initiatives
```sql
SELECT initiative_id, initiative_name, plant_id, material_id, effective_date, effect, inventory_value_impact_inr, data_origin FROM public.fact_hzl_initiative WHERE plant_id='HZL_DEMO_01'
```

### projects
```sql
SELECT project_id, project_name, plant_id, material_id, required_qty, required_date, data_origin FROM public.fact_project_requirement WHERE plant_id='HZL_DEMO_01'
```

### seasonality_monthly
```sql
SELECT plant_id, material_group, calendar_month, calendar_month_no, season_factor, trend_factor, expected_level_factor, is_forecast_period FROM public.seasonality_monthly WHERE plant_id='HZL_DEMO_01'
```

### seasonality_input
```sql
SELECT plant_id, material_group, calendar_month_no, season_index_derived, manual_override_index, basis FROM public.seasonality_input WHERE plant_id='HZL_DEMO_01'
```

### kpi_monthly
```sql
SELECT snapshot_date, posting_month, fiscal_year, fiscal_month, plant_id, kpi_code, kpi_value, kpi_uom, scenario_label, disclaimer FROM public.inventory_kpi_monthly WHERE plant_id='HZL_DEMO_01'
```

### reorder
```sql
SELECT recommendation_id, as_of_date, material_id, plant_id, available_qty, open_pr_qty, open_po_qty, safety_stock_qty, reorder_point_qty, max_stock_qty, min_order_qty, order_multiple, recommended_pr_date, recommended_qty, estimated_value_inr, priority, recommendation_reason, shutdown_id, shutdown_material_flag FROM public.reorder_recommendation WHERE plant_id='HZL_DEMO_01'
```

### reference
```sql
SELECT 'category_map'::text AS kind, business_category::text AS k1, material_group::text AS k2, mapping_status::text AS k3, ''::text AS k4 FROM public.category_map UNION ALL SELECT 'criticality', criticality::text, service_level_pct::text, '', '' FROM public.ref_criticality UNION ALL SELECT 'storage_location_type', storage_location_code::text, storage_location_desc::text, is_critical_store::text, '' FROM public.ref_storage_location_type UNION ALL SELECT 'storage_location', storage_location_id::text, storage_location_code::text, active_flag::text, '' FROM public.dim_storage_location WHERE plant_id='HZL_DEMO_01' UNION ALL SELECT 'pr_type', pr_type::text, pr_type_desc::text, shutdown_driven::text, note::text FROM public.dim_pr_type UNION ALL SELECT 'fiscal_month', calendar_month::text, fiscal_year::text, fiscal_month::text, growth_pct::text FROM public.ref_fiscal_month UNION ALL SELECT 'supplier_category', supplier_category::text, minimum_lead_time_days::text, maximum_lead_time_days::text, '' FROM public.ref_supplier_category UNION ALL SELECT 'movement_class', movement_class::text, nm_sm_code::text, '', '' FROM public.ref_movement_class UNION ALL SELECT 'movement_type', movement_type::text, stock_effect::text, '', '' FROM public.ref_movement_type UNION ALL SELECT 'material_group', material_group::text, base_uom::text, '', '' FROM public.ref_material_group UNION ALL SELECT 'plant', plant_id::text, plant_name::text, plant_type::text, currency::text FROM public.dim_plant WHERE plant_id='HZL_DEMO_01'
```

### test_case_labels
```sql
SELECT l.material_id, l.test_case, l.detail FROM public.test_case_labels l JOIN public.dim_material m ON m.material_id=l.material_id WHERE m.material_type IN ('ZSPR','ZSPN')
```
