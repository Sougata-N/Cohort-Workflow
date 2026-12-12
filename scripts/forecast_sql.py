"""Read-only SQL for the T2 forecast datasets (Neon neondb.public via Context Flow).
Plant HZL_DEMO_01, ZSPR/ZSPN only. One row per series (mat|plant) per day on a dense calendar.
Moving items = last 261 issue within 180 days of the as-of date (the ACTIVE and SM idle bands)."""
P = "'HZL_DEMO_01'"
MV = ("(SELECT * FROM public.fact_material_movement_part_001 UNION ALL "
      "SELECT * FROM public.fact_material_movement_part_002 UNION ALL "
      "SELECT * FROM public.fact_material_movement_part_003)")

def build(start, end, with_target):
    tgt = ("COALESCE(c.q,0)::float8 AS net_consumption, " if with_target else "")
    return f"""WITH mv AS (SELECT v.posting_date::date AS d, v.material_id, SUM(CASE WHEN v.movement_type::text='261' THEN v.quantity WHEN v.movement_type::text='262' THEN -v.quantity ELSE 0 END) AS q FROM {MV} v JOIN public.dim_material m ON m.material_id=v.material_id WHERE v.plant_id={P} AND v.movement_type::text IN ('261','262') AND m.material_type IN ('ZSPR','ZSPN') AND v.posting_date::date <= DATE '2025-12-31' GROUP BY 1,2),
moving AS (SELECT material_id FROM mv WHERE d >= DATE '2025-07-04' AND d <= DATE '2025-12-31' GROUP BY material_id HAVING SUM(q) <> 0),
cal AS (SELECT g::date AS d FROM generate_series(DATE '{start}', DATE '{end}', INTERVAL '1 day') g),
sd AS (SELECT cal.d, 1 AS shutdown_day FROM cal WHERE EXISTS (SELECT 1 FROM public.dim_shutdown_event e WHERE e.plant_id={P} AND cal.d BETWEEN e.planned_start_date::date AND e.planned_end_date::date)),
pm AS (SELECT f.material_id, o.planned_start_date::date AS d, SUM(f.required_qty) AS q FROM public.dim_maintenance_order o JOIN public.dim_equipment e ON e.equipment_id=o.equipment_id JOIN public.fact_maintenance_requirement f ON f.maintenance_order_id=o.maintenance_order_id WHERE e.plant_id={P} GROUP BY 1,2),
si AS (SELECT material_group, calendar_month_no, COALESCE(NULLIF(TRIM(manual_override_index),'')::numeric, season_index_derived) AS season_index FROM public.seasonality_input WHERE plant_id={P})
SELECT (mo.material_id || '|' || {P}) AS series_id, cal.d AS ds, {tgt}m.material_type AS material_type, COALESCE(sd.shutdown_day,0) AS shutdown_day, COALESCE(pm.q,0)::float8 AS planned_maintenance_qty, COALESCE(si.season_index,1)::float8 AS season_index FROM moving mo CROSS JOIN cal JOIN public.dim_material m ON m.material_id=mo.material_id LEFT JOIN mv c ON c.material_id=mo.material_id AND c.d=cal.d LEFT JOIN sd ON sd.d=cal.d LEFT JOIN pm ON pm.material_id=mo.material_id AND pm.d=cal.d LEFT JOIN si ON si.material_group=m.material_group AND si.calendar_month_no=EXTRACT(MONTH FROM cal.d)::int"""

TRAIN = build("2022-01-01", "2025-12-31", True)
FUTURE = build("2026-01-01", "2026-12-31", False)
if __name__ == "__main__":
    print(len(TRAIN), len(FUTURE)); print(TRAIN)
