"""Generates public/data/SCHEMA.md (v5) from the built files so it can never drift from them."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import OUT

DESCR = {
 "dims.json": "Reference data: plant, idle bands, rules, UoM by group, criticality, storage locations, PR types (with shutdown flag), supplier categories, fiscal months, proposed categories, equipment, suppliers.",
 "kpis.json": "Source KPI series by month-end 2022-2025 (simulated baseline).",
 "inventory_summary.json": "Stock position roll-ups (total, idle band, status, type, group, criticality, warehouse, insurance). Stock lines only.",
 "materials.json": "Material master with stock, rule-based idle band and status next to the source flags, plant-level parameters, excess, obsolete-since. No-stock codes marked.",
 "reorder.json": "Source reorder recommendations as published (63 materials).",
 "plan_vs_actual.json": "Monthly plan vs PO vs GR value by group and type. Variance = Plan - PO.",
 "consumption_daily.json": "Daily net consumption (261 minus 262) per material, dense, 0 where none.",
 "warehouse_stock.json": "Stock by storage location and material at the as-of date.",
 "stock_monthly.json": "Month-end stock snapshots per material 2022-2025.",
 "purchase_requisitions.json": "PR lines with type, status, dates, shutdown flag by type and shutdown link.",
 "purchase_orders.json": "PO lines with promised date, ordered/received/open quantity.",
 "goods_receipts.json": "GR lines.",
 "lead_times_po.json": "PO-to-GR lead time per PO line.",
 "lead_times.json": "Lead time mean and spread per material and supplier.",
 "open_pos.json": "Open PO lines with promised dates (pipeline detail).",
 "pipeline.json": "Open PO pipeline per material, with snapshot on-order for comparison.",
 "shutdowns.json": "Shutdown events 2022-2026.",
 "shutdown_materials.json": "Planned material requirements per shutdown and equipment.",
 "shutdown_calendar.json": "Daily shutdown flag 2022-01-01..2026-12-31 (2026 planned, known in advance).",
 "maintenance.json": "Maintenance orders with material requirements and equipment criticality.",
 "projects.json": "Project requirements and due dates (simulated).",
 "rop_history.json": "Reorder point change history.",
 "budgets.json": "Budget vs actual consumption and PR value by month, group and type (INR).",
 "initiatives.json": "Listed initiatives with inventory value impact (simulated).",
 "seasonality_monthly.json": "Season, trend and expected level factors by group and month (2026 marked as forecast period).",
 "seasonality_index.json": "Season index by group and calendar month (derived and manual override).",
 "insurance_spares.json": "Materials held as insurance spares.",
 "obsolete_since.json": "Obsolete materials with obsolete-since date and fiscal year.",
 "categories.json": "Proposed business categories per material group (to confirm*).",
 "mismatches.json": "Source flag vs rule or fact disagreements; rules win.",
}
SRC = {
 "materials.json": "dim_material, inventory_classification, material_plant_classification, ref_material_group, fact_material_movement parts (last issue)",
 "consumption_daily.json": "fact_material_movement_part_001..003 (movement 261, 262)",
 "stock_monthly.json": "fact_inventory_snapshot_part_001..004", "reorder.json": "reorder_recommendation",
 "plan_vs_actual.json": "business_plan_vs_actual", "budgets.json": "budget_consumption_pr", "rop_history.json": "fact_rop_change_history",
 "initiatives.json": "fact_hzl_initiative", "projects.json": "fact_project_requirement", "kpis.json": "inventory_kpi_monthly",
 "purchase_requisitions.json": "fact_purchase_requisition, dim_pr_type, fact_purchase_requisition_v2", "purchase_orders.json": "fact_purchase_order, fact_goods_receipt",
 "goods_receipts.json": "fact_goods_receipt", "shutdowns.json": "dim_shutdown_event, fact_shutdown_schedule", "shutdown_materials.json": "fact_shutdown_schedule",
 "shutdown_calendar.json": "dim_shutdown_event", "maintenance.json": "dim_maintenance_order, fact_maintenance_requirement, dim_equipment",
 "seasonality_monthly.json": "seasonality_monthly", "seasonality_index.json": "seasonality_input", "dims.json": "dim_plant, ref_* tables, dim_storage_location, dim_pr_type, category_map, dim_equipment, dim_supplier",
}
UNITS = {"qty": "quantity in the row's uom", "inr": "INR", "date": "date YYYY-MM-DD", "days": "days"}


def unit_of(c):
    if c.endswith("_inr") or c == "unit_cost_inr": return "INR"
    if "qty" in c or c in ("issue_261", "return_262", "net_consumption"): return "uom of the row"
    if c.endswith("_days") or c.startswith("days_") or c == "idle_days": return "days"
    if "date" in c or c in ("date", "first_gr", "last_gr") or c.startswith("first_") and "use" in c: return "date"
    if c.endswith("_pct"): return "%"
    return ""


def write_schema(files, chk, mm):
    L = ["# Data schema v5", "",
         "Source: Neon neondb.public via Context Flow (read-only). Plant HZL_DEMO_01, material types ZSPR and ZSPN only. As-of date 2025-12-31.",
         "Simulated demo data. Items marked * are assumed - HZL to confirm. Exact SQL and sync ids are in docs/DATA_SQL.md (not served).", "",
         "Conventions: every quantity row carries a `uom` (EA, L or SET); quantities are never added across units. Dates YYYY-MM-DD; missing values are `null`. ",
         "Table files are `{meta..., columns:[...], rows:[[...]]}`. FY runs April-March; halves Apr-Sep and Oct-Mar.",
         "Idle bands (days since last issue)*: Active 0-90, SM 91-180, NM 181-365, Obsolete >365. Overstock = available > 1.5 x max stock; excess = available - max stock, overstock only.",
         "No-stock codes (no stock record and no movement) are kept in `materials.json` with `has_stock=false`, `in_totals=false` and are left out of every total.", "",
         "| File | Purpose | Rows |", "|---|---|---|"]
    for k in sorted(files):
        L.append(f"| {k} | {DESCR.get(k, '')} | {files[k]['rows']} |")
    L.append("")
    for k in sorted(files):
        v = files[k]
        L += [f"## {k}", "", DESCR.get(k, ""), "", f"- Rows: {v['rows']}", f"- Source tables: {SRC.get(k, 'derived from other published files')}"]
        cols = v.get("columns")
        if cols:
            L += ["", "| Field | Type | Unit |", "|---|---|---|"]
            for c in cols:
                t = v.get("types", {}).get(c, "")
                t = "number" if ("float" in t or "int" in t) else "boolean" if "bool" in t else "string/date" if t else ""
                L.append(f"| {c} | {t} | {unit_of(c)} |")
        L.append("")
    L += ["## Caveats", "",
          "- Plant-level safety stock and max stock: taken from the reorder recommendation (63 materials), else parsed from the status reason, else half of the all-plants master value* (observed ratio 2.0 on 63 materials).",
          "- `inventory_status_flag` is the source flag; `status_rule` applies the briefed rules (VITAL below safety stock = CRITICAL_SHORTAGE*). Differences are in `mismatches.json`.",
          "- Source flags that disagree with the facts are reported, not silently fixed: " + ", ".join(f"{a}: {b}" for a, b in mm.items()) + ".",
          "- `test_case_labels` is simulated and scoring-only; it is kept in `scoring/`, outside the served folder.",
          "- Push, mail and HZL environment features are \"Simulated - not connected\".",
          "- Refresh 06:00 IST daily* is planned, not scheduled (see manifest.json)."]
    open(os.path.join(OUT, "SCHEMA.md"), "w").write("\n".join(L) + "\n")
