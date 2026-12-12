"""Extra T1 files: lead times, PRs, POs, GRs, pipeline, shutdowns, seasonality, maintenance, projects, ROP history, budgets,
initiatives, insurance, obsolete-since, categories, kpis; labels go to scoring/ (never public/)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *


def build(mats, CHK, MISM):
    files = {}
    uom = mats.set_index("material_id").uom
    cost = mats.set_index("material_id").unit_cost_inr
    for k in ("pr", "po", "gr"):
        pass
    # ---------- PRs
    q = raw("requisitions")
    for c in ["request_date", "approval_date", "required_date"]:
        q[c] = pd.to_datetime(q[c])
    q["uom"] = q.material_id.map(uom)
    q["shutdown_flag_by_type"] = q.pr_type_shutdown_driven
    q["shutdown_ref"] = q.shutdown_id.fillna(q.shutdown_id_inferred)
    q["shutdown_ref_basis"] = np.where(q.shutdown_id.notna(), "explicit", np.where(q.shutdown_id_inferred.notna(), "inferred", None))
    q["fiscal_year"] = q.request_date.map(fy); q["fy_half"] = q.request_date.map(fy_half)
    q["value_inr"] = q.approved_qty * q.material_id.map(cost)
    files["purchase_requisitions.json"] = table_file("purchase_requisitions.json", q, {
        "grain": "PR line", "note": "shutdown_flag_by_type comes from the PR type table (Y / N / Partly); shutdown_ref is the explicit shutdown id, else the inferred one. value_inr = approved_qty x current standard unit cost (indicative)"},
        ["pr_number", "pr_item", "pr_type", "pr_type_desc", "shutdown_flag_by_type", "material_id", "uom", "request_date", "approval_date", "required_date",
         "requested_qty", "approved_qty", "priority", "status", "shutdown_ref", "shutdown_ref_basis", "stock_plus_on_order_qty", "reorder_point_at_request",
         "fiscal_year", "fy_half", "value_inr"])
    CHK["pr_rows"] = int(len(q)); CHK["pr_first_request"] = q.request_date.min().strftime("%Y-%m-%d"); CHK["pr_last_request"] = q.request_date.max().strftime("%Y-%m-%d")
    # shutdown-driven PR types vs explicit links
    zspr_no = q[(q.pr_type == "ZSPR") & q.shutdown_ref.isna()]
    MISM.append(("ZSPR PR (Partly shutdown-driven) without any shutdown link", f"{len(zspr_no)} lines", "", "flag Partly kept; no shutdown_ref"))

    # ---------- POs, GRs
    p = raw("purchase_orders"); g = raw("goods_receipts")
    for c in ["po_date", "promised_delivery_date"]:
        p[c] = pd.to_datetime(p[c])
    g["posting_date"] = pd.to_datetime(g.posting_date)
    p["uom"] = p.material_id.map(uom); g["uom"] = g.material_id.map(uom)
    p["value_inr"] = p.ordered_qty * p.unit_price_inr
    recd = g.groupby(["po_number", "po_item"]).agg(received_qty=("received_qty", "sum"), rejected_qty=("rejected_qty", "sum"),
                                                   first_gr=("posting_date", "min"), last_gr=("posting_date", "max"), gr_count=("gr_number", "count")).reset_index()
    p = p.merge(recd, on=["po_number", "po_item"], how="left")
    p["received_qty"] = p.received_qty.fillna(0); p["rejected_qty"] = p.rejected_qty.fillna(0)
    p["open_qty"] = (p.ordered_qty - p.received_qty).clip(lower=0)
    files["purchase_orders.json"] = table_file("purchase_orders.json", p, {"grain": "PO line", "note": "ordered_qty is the approved PR quantity; received_qty is summed from goods receipts"},
        ["po_number", "po_item", "pr_number", "pr_item", "pr_type", "material_id", "uom", "supplier_id", "po_date", "promised_delivery_date", "status", "expedited_flag",
         "ordered_qty", "received_qty", "rejected_qty", "open_qty", "unit_price_inr", "value_inr", "first_gr", "last_gr", "gr_count"])
    files["goods_receipts.json"] = table_file("goods_receipts.json", g, {"grain": "GR line"},
        ["gr_number", "gr_item", "po_number", "po_item", "material_id", "uom", "posting_date", "received_qty", "rejected_qty", "status"])
    CHK["po_rows"] = int(len(p)); CHK["gr_rows"] = int(len(g)); CHK["po_with_gr"] = int(p.first_gr.notna().sum())
    CHK["gr_orphans_without_po"] = int((~g.set_index(["po_number", "po_item"]).index.isin(p.set_index(["po_number", "po_item"]).index)).sum())
    # status vs facts
    st_open_with_gr = p[(p.status.str.startswith("OPEN")) & (p.received_qty >= p.ordered_qty)]
    st_recv_no_gr = p[(p.status == "RECEIVED") & p.first_gr.isna()]
    CHK["po_open_but_fully_received"] = int(len(st_open_with_gr)); CHK["po_received_but_no_gr"] = int(len(st_recv_no_gr))
    for r in st_open_with_gr.itertuples():
        MISM.append(("PO status OPEN but fully received per GR", r.po_number, r.status, "RECEIVED"))
    for r in st_recv_no_gr.itertuples():
        MISM.append(("PO status RECEIVED but no GR", r.po_number, r.status, "no GR found"))

    # ---------- lead times
    lt = p[p.first_gr.notna()].copy()
    lt["lead_days"] = (lt.first_gr - lt.po_date).dt.days
    lt["lead_days_last"] = (lt.last_gr - lt.po_date).dt.days
    lt["promised_days"] = (lt.promised_delivery_date - lt.po_date).dt.days
    lt["late_days"] = (lt.first_gr - lt.promised_delivery_date).dt.days
    ltp = lt[["po_number", "po_item", "material_id", "supplier_id", "po_date", "first_gr", "last_gr", "lead_days", "lead_days_last", "promised_days", "late_days"]]
    files["lead_times_po.json"] = table_file("lead_times_po.json", ltp, {"grain": "PO line with a GR", "definition": "lead_days = first GR posting date - PO date (calendar days); lead_days_last uses the last GR"})
    grp = lt.groupby(["material_id", "supplier_id"]).lead_days.agg(["count", "mean", "std", "min", "median", "max"]).reset_index()
    grp.columns = ["material_id", "supplier_id", "po_count", "lead_mean_days", "lead_std_days", "lead_min_days", "lead_median_days", "lead_max_days"]
    grp["lead_std_days"] = grp.lead_std_days.round(2); grp["lead_mean_days"] = grp.lead_mean_days.round(2)
    grp["planned_delivery_days"] = grp.material_id.map(mats.set_index("material_id").planned_delivery_days)
    sup = raw("suppliers").set_index("supplier_id")
    grp["supplier_category"] = grp.supplier_id.map(sup.supplier_category); grp["supplier_standard_lead_days"] = grp.supplier_id.map(sup.standard_lead_time_days)
    files["lead_times.json"] = table_file("lead_times.json", grp, {"grain": "material x supplier", "note": "std is null where only one PO; T2 uses mean and spread for timing, safety stock and PR dates"})
    gm = lt.groupby("material_id").lead_days.agg(["count", "mean", "std"])
    CHK["lead_time_pairs"] = int(len(grp)); CHK["lead_days_overall_mean"] = round(float(lt.lead_days.mean()), 2); CHK["lead_days_negative"] = int((lt.lead_days < 0).sum())

    # ---------- pipeline & open POs (promised)
    op = p[p.status.str.startswith("OPEN") | (p.open_qty > 0)].copy()
    op["days_to_promised"] = (op.promised_delivery_date - ASOF).dt.days
    op["overdue_at_asof"] = op.days_to_promised < 0
    op["pipeline_value_inr"] = op.open_qty * op.unit_price_inr
    files["open_pos.json"] = table_file("open_pos.json", op, {"as_of": "2025-12-31", "grain": "open PO line", "definition": "open = status OPEN/OPEN_DELAYED or ordered > received; promised date from the PO"},
        ["po_number", "po_item", "pr_number", "pr_type", "material_id", "uom", "supplier_id", "po_date", "promised_delivery_date", "status", "expedited_flag", "ordered_qty",
         "received_qty", "open_qty", "unit_price_inr", "pipeline_value_inr", "days_to_promised", "overdue_at_asof"])
    pipe = op.groupby(["material_id", "uom"]).agg(open_po_lines=("po_number", "count"), open_po_qty=("open_qty", "sum"), open_po_value_inr=("pipeline_value_inr", "sum"),
                                                 first_promised=("promised_delivery_date", "min"), last_promised=("promised_delivery_date", "max")).reset_index()
    pipe = pipe.merge(mats[["material_id", "available_qty", "idle_band_rule", "status_rule"]], on="material_id", how="left")
    ins = raw("stock_monthly"); ins = ins[ins.snapshot_date == "2025-12-31"].set_index("material_id")
    pipe["in_transit_qty"] = pipe.material_id.map(ins.in_transit_qty); pipe["snapshot_on_order_qty"] = pipe.material_id.map(ins.on_order_qty)
    files["pipeline.json"] = table_file("pipeline.json", pipe, {"as_of": "2025-12-31", "grain": "material", "note": "open PO quantities from PO less GR; snapshot_on_order_qty is the month-end snapshot figure for comparison"})
    CHK["open_po_lines"] = int(len(op)); CHK["open_po_value_inr"] = round(float(op.pipeline_value_inr.sum()), 2)
    cmp_ = pipe.dropna(subset=["snapshot_on_order_qty"]); CHK["open_po_vs_snapshot_on_order_mismatch_materials"] = int(((cmp_.open_po_qty - cmp_.snapshot_on_order_qty).abs() > 0.5).sum())
    for r in cmp_[(cmp_.open_po_qty - cmp_.snapshot_on_order_qty).abs() > 0.5].itertuples():
        MISM.append(("open PO qty (PO less GR) differs from snapshot on_order_qty", r.material_id, r.snapshot_on_order_qty, r.open_po_qty))

    # ---------- shutdowns 2022-26
    s = raw("shutdowns")
    for c in ["planned_start_date", "planned_end_date"]:
        s[c] = pd.to_datetime(s[c])
    s["uom"] = s.material_id.map(uom)
    ev = s.groupby(["shutdown_id", "planned_start_date", "planned_end_date", "status"]).agg(materials=("material_id", "nunique"), lines=("material_id", "size")).reset_index()
    ev["duration_days"] = (ev.planned_end_date - ev.planned_start_date).dt.days + 1
    ev["fiscal_year"] = ev.planned_start_date.map(fy)
    files["shutdowns.json"] = table_file("shutdowns.json", ev, {"grain": "shutdown event", "range": "2022-2026"})
    files["shutdown_materials.json"] = table_file("shutdown_materials.json", s, {"grain": "shutdown x equipment x material"},
        ["shutdown_id", "planned_start_date", "planned_end_date", "status", "equipment_id", "material_id", "uom", "required_qty"])
    CHK["shutdown_events"] = int(len(ev)); CHK["shutdown_first"] = ev.planned_start_date.min().strftime("%Y-%m-%d"); CHK["shutdown_last"] = ev.planned_end_date.max().strftime("%Y-%m-%d")
    # shutdown day calendar for modelling (covariate source): 2022-01-01..2026-12-31
    days = pd.date_range("2022-01-01", "2026-12-31"); cal = pd.DataFrame({"date": days, "shutdown_day": 0, "shutdown_id": None})
    for r in ev.itertuples():
        m_ = (cal.date >= r.planned_start_date) & (cal.date <= r.planned_end_date); cal.loc[m_, "shutdown_day"] = 1; cal.loc[m_, "shutdown_id"] = r.shutdown_id
    files["shutdown_calendar.json"] = table_file("shutdown_calendar.json", cal, {"grain": "day 2022-01-01..2026-12-31", "note": "planned shutdown calendar; 2026 events are PLANNED so shutdown_day is known in advance for 2026"})
    CHK["shutdown_days_total"] = int(cal.shutdown_day.sum()); CHK["shutdown_days_2026"] = int(cal[cal.date.dt.year == 2026].shutdown_day.sum())

    # ---------- maintenance
    mt = raw("maintenance")
    for c in ["planned_start_date", "planned_end_date", "requirement_date"]:
        mt[c] = pd.to_datetime(mt[c])
    mt["uom"] = mt.material_id.map(uom)
    files["maintenance.json"] = table_file("maintenance.json", mt, {"grain": "maintenance order x material requirement", "note": "orders without a material line have null material_id"},
        ["maintenance_order_id", "equipment_id", "equipment_type", "equipment_criticality", "maintenance_type", "planned_start_date", "planned_end_date", "requirement_date", "priority",
         "material_id", "uom", "required_qty", "pr_type", "status", "planned_month"])
    CHK["maintenance_rows"] = int(len(mt)); CHK["maintenance_orders"] = int(mt.maintenance_order_id.nunique())
    # ---------- projects
    pj = small("projects"); pj["uom"] = pj.material_id.map(uom); pj["value_inr"] = pj.required_qty * pj.material_id.map(cost)
    pj["data_origin"] = "SIMULATED"
    files["projects.json"] = table_file("projects.json", pj, {"note": "project requirements are simulated; required_date is the due date"}, ["project_id", "project_name", "material_id", "uom", "required_qty", "required_date", "value_inr", "data_origin"])
    # ---------- ROP history
    rh = small("rop_history"); rh["uom"] = rh.material_id.map(uom); rh["change_pct"] = ((rh.new_reorder_point_qty / rh.old_reorder_point_qty - 1) * 100).round(2)
    files["rop_history.json"] = table_file("rop_history.json", rh.sort_values(["material_id", "change_date"]), {"note": "reorder point changes, plant HZL_DEMO_01"},
        ["material_id", "uom", "change_date", "mrp_type", "old_reorder_point_qty", "new_reorder_point_qty", "change_pct", "avg_daily_demand_at_change", "lead_time_days", "change_reason"])
    CHK["rop_history_rows"] = int(len(rh)); CHK["rop_history_first"] = str(rh.change_date.min()); CHK["rop_history_last"] = str(rh.change_date.max())
    # ---------- budgets
    b = small("budget"); b["month"] = pd.to_datetime(b.calendar_month + "-01"); b["fiscal_year"] = b.month.map(fy); b["calendar_year"] = b.month.dt.year
    b["calendar_quarter"] = b.month.dt.year.astype(str) + "-Q" + b.month.dt.quarter.astype(str)
    cm = {r.material_group: r.business_category for r in small("category_map").itertuples()}; b["category_proposed"] = b.material_group.map(cm)
    b["consumption_variance_inr"] = b.consumption_budget_inr - b.actual_consumption_inr; b["pr_variance_inr"] = b.pr_budget_inr - b.actual_pr_inr
    files["budgets.json"] = table_file("budgets.json", b, {"unit": "INR", "note": "budget vs actual consumption and PR value; variance = budget - actual (+ = under budget); warehouse and material levels not available",
                                                          "data_origin": "SYNTHETIC"},
        ["calendar_month", "calendar_year", "calendar_quarter", "fiscal_year", "material_type", "material_group", "category_proposed", "consumption_budget_inr", "actual_consumption_inr",
         "consumption_variance_inr", "pr_budget_inr", "actual_pr_inr", "pr_variance_inr"])
    CHK["budget_rows"] = int(len(b)); CHK["budget_months"] = f"{b.calendar_month.min()}..{b.calendar_month.max()}"
    # ---------- initiatives
    it = small("initiatives"); it["uom"] = it.material_id.map(uom); it["data_origin"] = "SIMULATED"
    files["initiatives.json"] = table_file("initiatives.json", it, {"note": "listed initiatives; KPI work nets these out"},
        ["initiative_id", "initiative_name", "material_id", "uom", "effective_date", "effect", "inventory_value_impact_inr", "data_origin"])
    # ---------- seasonality
    sm_ = small("seasonality_monthly"); si = small("seasonality_input")
    files["seasonality_monthly.json"] = table_file("seasonality_monthly.json", sm_, {"grain": "material group x month", "note": "is_forecast_period marks 2026 rows"},
        ["material_group", "calendar_month", "calendar_month_no", "season_factor", "trend_factor", "expected_level_factor", "is_forecast_period"])
    files["seasonality_index.json"] = table_file("seasonality_index.json", si, {"grain": "material group x calendar month number", "note": "season_index = manual override where present, else derived"},
        ["material_group", "calendar_month_no", "season_index_derived", "manual_override_index", "basis"])
    CHK["seasonality_forecast_rows"] = int((sm_.is_forecast_period == "Y").sum()); CHK["seasonality_rows"] = int(len(sm_))
    # ---------- insurance spares and obsolete-since (materials subsets)
    insu = mats[mats.insurance_spare_flag == "Y"]
    files["insurance_spares.json"] = table_file("insurance_spares.json", insu, {"as_of": "2025-12-31", "note": "materials flagged as insurance spares in the material master"},
        ["material_id", "material_description", "uom", "criticality", "storage_location_id", "available_qty", "inventory_value_inr", "safety_stock_plant", "reorder_point_plant", "idle_band_rule", "status_rule"])
    ob = mats[mats.obsolete_since_date.notna() | (mats.idle_band_rule == "OBSOLETE")]
    files["obsolete_since.json"] = table_file("obsolete_since.json", ob, {"as_of": "2025-12-31", "note": "obsolete_since_date from the material master; rule band recomputed from last issue (>365 days)"},
        ["material_id", "material_description", "uom", "last_issue_date", "idle_days", "obsolete_since_date", "fy_obsolete_since", "available_qty", "inventory_value_inr", "idle_band_rule", "idle_band_flag"])
    CHK["insurance_spares"] = int(len(insu)); CHK["obsolete_materials"] = int(len(ob)); CHK["obsolete_value_inr"] = round(float(ob.inventory_value_inr.sum()), 2)
    # ---------- categories (proposed)
    cat = small("category_map")[["material_group", "business_category", "mapping_status"]]
    cat["uom"] = cat.material_group.map({r.material_group: r.base_uom for r in small("material_group").itertuples()})
    files["categories.json"] = table_file("categories.json", cat, {"note": "PROPOSED mapping - business to confirm*"})
    # ---------- KPIs (published monthly series, simulated baseline)
    k = small("kpi_monthly").drop(columns=["created_at", "source_file", "data_origin"], errors="ignore")
    k["scenario_label"] = "SIMULATED_BASELINE"
    files["kpis.json"] = table_file("kpis.json", k.sort_values(["kpi_code", "snapshot_date"]), {"grain": "KPI code x month-end 2022-01..2025-12", "label": "Simulated baseline from the source; not actual performance",
        "note": "T3 recomputes dashboard KPIs from the published facts; these are the source series"},
        ["snapshot_date", "posting_month", "fiscal_year", "fiscal_month", "kpi_code", "kpi_value", "kpi_uom", "scenario_label"])
    last = k[(k.snapshot_date == "2025-12-31")].set_index("kpi_code")
    for code, mine in [("GROSS_INVENTORY_VALUE_INR", CHK["inventory_value_inr_total"])]:
        if code in last.index:
            v = float(last.loc[code, "kpi_value"]); CHK["kpi_gross_inventory_value_dec25"] = v
            CHK["kpi_vs_materials_value_diff_inr"] = round(v - mine, 2)
            if abs(v - mine) > 1:
                MISM.append(("source KPI gross inventory value vs sum of material stock value", code, v, mine))
    CHK["kpi_rows"] = int(len(k))
    # ---------- labels -> scoring/ only
    lab = small("test_case_labels")
    os.makedirs(SCORING, exist_ok=True)
    with open(os.path.join(SCORING, "test_case_labels.json"), "w") as f:
        json.dump({"label": "SIMULATED - scoring only, never a model input", "columns": ["material_id", "test_case", "detail"],
                   "rows": lab[["material_id", "test_case", "detail"]].values.tolist()}, f, separators=(",", ":"))
    CHK["test_case_labels_rows"] = int(len(lab))
    return files
