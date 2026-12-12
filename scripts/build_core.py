"""Core T1 files: dims, materials, inventory_summary, warehouse_stock, stock_monthly, reorder, plan_vs_actual, consumption_daily, kpis."""
import re, sys
sys.path.insert(0, __import__("os").path.dirname(__file__))
from common import *

CHK = {}   # checks collected for the manifest
MISM = []  # rule-vs-flag mismatches


def build_materials():
    m = raw("materials")
    c = raw("consumption")
    c["posting_date"] = pd.to_datetime(c.posting_date)
    rec = small("reorder")
    # last issue (261) per material from the movement facts, plant HZL_DEMO_01 only
    last = c[c.issue_261_qty > 0].groupby("material_id").posting_date.max()
    m["last_issue_date"] = m.material_id.map(last)
    m["idle_days"] = (ASOF - m.last_issue_date).dt.days
    m["has_stock"] = m.available_qty.notna()
    m["in_totals"] = m.has_stock
    m["idle_band_rule"] = m.idle_days.map(band)
    m["idle_band_flag"] = m.nm_sm_class.map({"ACTIVE": "ACTIVE", "SM": "SM", "NM": "NM", "OBSOLETE": "OBSOLETE"})
    # plant-level planning parameters: dim_material carries all-plants values (about 2x the plant level)
    r = rec.set_index("material_id")
    def parse(reason, pat):
        mm = re.search(pat, reason if isinstance(reason, str) else "")
        return float(mm.group(1)) if mm else None
    ss, mx, src = [], [], []
    for row in m.itertuples():
        mid = row.material_id
        if mid in r.index:
            ss.append(r.at[mid, "safety_stock_qty"]); mx.append(r.at[mid, "max_stock_qty"]); src.append("reorder_recommendation")
            continue
        s = parse(row.status_reason, r"safety stock (\d+(?:\.\d+)?)")
        x = parse(row.status_reason, r"1\.5 x max stock (\d+(?:\.\d+)?)")
        ss.append(s); mx.append(x / 1.5 if x else None)
        src.append("inventory_classification.status_reason" if (s or x) else "not available")
    m["safety_stock_plant"] = ss
    m["max_stock_plant"] = mx
    m["plant_param_source"] = src
    m["reorder_point_plant"] = m.material_id.map(r.reorder_point_qty)
    # dim_material parameters are all-plants values; where the plant value is missing use half* (observed ratio 1.98-2.03 on 63 materials; HZL to confirm)
    for col, dimcol in [("safety_stock_plant", "safety_stock_qty"), ("max_stock_plant", "max_stock_qty"), ("reorder_point_plant", "reorder_point_qty")]:
        miss = m[col].isna() & m[dimcol].notna() & m.available_qty.notna()
        m.loc[miss, col] = m.loc[miss, dimcol] / 2.0
        if col == "max_stock_plant":
            m.loc[miss & m.plant_param_source.eq("inventory_classification.status_reason"), "plant_param_source"] = "status_reason (max) + half of all-plants value*"
            m.loc[miss & m.plant_param_source.eq("not available"), "plant_param_source"] = "half of all-plants value*"
    m["avg_daily_demand_2025_plant"] = m.material_id.map(
        c[c.posting_date.dt.year == 2025].groupby("material_id").net_consumption_qty.sum() / 365.0)
    m["avg_daily_demand_2025_plant"] = np.where(m.has_stock | m.material_id.isin(c.material_id), m.avg_daily_demand_2025_plant.fillna(0), np.nan)
    # rule status
    def rule_status(x):
        if not x.has_stock:
            return "NO_STOCK"
        if pd.notna(x.max_stock_plant) and x.available_qty > 1.5 * x.max_stock_plant:
            return "OVERSTOCK"
        if pd.notna(x.safety_stock_plant) and x.available_qty < x.safety_stock_plant:
            return "CRITICAL_SHORTAGE" if x.criticality == "VITAL" else "UNDERSTOCK"  # * VITAL below safety stock = critical shortage; HZL to confirm
        return "NORMAL"
    m["status_rule"] = m.apply(rule_status, axis=1)
    m["excess_qty"] = np.where(m.status_rule == "OVERSTOCK", m.available_qty - m.max_stock_plant, 0.0)
    m.loc[~m.has_stock, "excess_qty"] = np.nan
    m["excess_value_inr"] = m.excess_qty * m.unit_cost_inr
    m["doh_180_breach"] = m.days_on_hand > 180
    m["fy_obsolete_since"] = m.obsolete_since_date.map(lambda v: fy(pd.Timestamp(v)) if pd.notna(v) else None)
    # mismatches
    for x in m.itertuples():
        if x.idle_band_rule != (x.idle_band_flag if x.has_stock else "NO_MOVEMENT") and not (not x.has_stock):
            MISM.append(("movement band", x.material_id, x.idle_band_flag, x.idle_band_rule))
        if not x.has_stock:
            MISM.append(("no-stock material carries class flag", x.material_id, x.nm_sm_class,
                         "no issue and no stock in HZL_DEMO_01; rule band NO_MOVEMENT; kept in master list, excluded from totals"))
        elif x.status_rule != x.inventory_status:
            MISM.append(("inventory status", x.material_id, x.inventory_status, x.status_rule))
        if pd.notna(x.obsolete_since_date) and x.idle_band_rule != "OBSOLETE":
            MISM.append(("obsolete_since set but rule band not obsolete", x.material_id, x.obsolete_since_date, x.idle_band_rule))
        if x.has_stock and x.idle_band_rule == "OBSOLETE" and pd.isna(x.obsolete_since_date):
            MISM.append(("rule obsolete but obsolete_since blank", x.material_id, "", ""))
    return m


MAT_COLS = ["material_id", "material_description", "material_type", "material_group", "material_subgroup", "uom",
            "criticality", "abc_class", "xyz_class", "demand_class", "forecast_method", "shutdown_material_flag",
            "repairable_flag", "insurance_spare_flag", "storage_location_id", "unit_cost_inr", "available_qty",
            "inventory_value_inr", "has_stock", "in_totals", "first_use_date", "material_created_date",
            "last_issue_date", "idle_days", "idle_band_rule", "idle_band_flag", "movement_class_flag", "obsolete_since_date",
            "fy_obsolete_since", "inventory_status_flag", "status_rule", "status_reason", "safety_stock_plant",
            "reorder_point_plant", "max_stock_plant", "plant_param_source", "excess_qty", "excess_value_inr",
            "days_on_hand", "doh_over_180", "trailing_12m_demand_qty", "avg_daily_demand_2025_plant",
            "min_order_qty", "order_multiple", "planned_delivery_days", "shelf_life_days"]


def main():
    m = build_materials()
    m["uom"] = m.base_uom
    m["movement_class_flag"] = m.movement_class
    m["inventory_status_flag"] = m.inventory_status
    m["doh_over_180"] = m.days_on_hand.gt(180).astype(object)
    m.loc[~m.has_stock, "doh_over_180"] = None
    for c in ["first_use_date", "material_created_date", "obsolete_since_date"]:
        m[c] = pd.to_datetime(m[c])
    meta = {"as_of": "2025-12-31", "plant": PLANT, "material_types": ["ZSPR", "ZSPN"],
            "note": "no-stock codes have has_stock=false and in_totals=false; planning parameters are plant-level"}
    mf = table_file("materials.json", m, meta, MAT_COLS)
    mats = m
    st = m[m.in_totals]
    CHK["materials_total"] = int(len(m)); CHK["materials_with_stock"] = int(len(st)); CHK["materials_no_stock"] = int((~m.has_stock).sum())
    CHK["inventory_value_inr_total"] = round(float(st.inventory_value_inr.sum()), 2)
    CHK["inventory_value_recomputed_inr"] = round(float((st.available_qty * st.unit_cost_inr).sum()), 2)
    files = {"materials.json": mf}

    # ---- dims
    cat = small("category_map")
    dims = {"as_of": "2025-12-31", "plant": small("plant").iloc[0].to_dict(),
            "idle_bands": [{"band": "ACTIVE", "min_days": 0, "max_days": 90}, {"band": "SM", "min_days": 91, "max_days": 180},
                           {"band": "NM", "min_days": 181, "max_days": 365}, {"band": "OBSOLETE", "min_days": 366, "max_days": None}],
            "rules": {"overstock": "available > 1.5 x max stock (plant level)", "excess": "available - max stock, overstock materials only",
                      "fiscal_year": "April-March", "halves": ["Apr-Sep", "Oct-Mar"],
                      "movement_net": "net consumption = movement 261 minus movement 262"},
            "uom_by_group": {r.material_group: r.base_uom for r in small("material_group").itertuples()},
            "criticality": small("ref_criticality").to_dict("records"),
            "storage_locations": [], "movement_types": small("movement_type").to_dict("records"),
            "movement_classes": small("movement_class").to_dict("records"),
            "supplier_categories": small("supplier_category").to_dict("records"),
            "fiscal_months": small("fiscal_month").to_dict("records"),
            "categories": cat.drop(columns=["data_origin"], errors="ignore").to_dict("records"),
            "equipment": raw("equipment").to_dict("records"),
            "suppliers": raw("suppliers").to_dict("records"),
            "material_groups": sorted(m.material_group.unique()), "material_types": ["ZSPR", "ZSPN"],
            "assumptions": ["* Idle-band thresholds Active 0-90, SM 91-180, NM 181-365, Obsolete >365 are as briefed; HZL to confirm",
                            "* Business categories are PROPOSED by the data source; HZL to confirm"]}
    sl = small("storage_location").merge(small("ref_storage_location_type"), on="storage_location_code")
    dims["storage_locations"] = sl[["storage_location_id", "storage_location_code", "storage_location_desc", "is_critical_store"]].to_dict("records")
    dims["pr_types"] = small("pr_type")[["pr_type", "pr_type_desc", "shutdown_driven", "note"]].rename(columns={"shutdown_driven": "shutdown_flag"}).to_dict("records")
    for r_ in dims["pr_types"]:
        r_["note"] = "Descriptions are proposed; HZL to confirm against its PR document types before go-live*"
    for k in ("equipment", "suppliers"):
        dims[k] = json.loads(json.dumps(dims[k], default=lambda o: None if pd.isna(o) else str(o)))
    dims = json.loads(json.dumps(dims, default=str).replace("NaN", "null"))
    files["dims.json"] = {"file": "dims.json", "rows": sum(len(v) for v in dims.values() if isinstance(v, list)), "bytes": write_json("dims.json", dims)}

    # ---- warehouse stock
    wh = st[["storage_location_id", "material_id", "material_group", "material_type", "criticality", "uom", "available_qty", "unit_cost_inr", "inventory_value_inr"]].copy()
    wh["category_proposed"] = wh.material_group.map({r.material_group: r.business_category for r in cat.itertuples()})
    files["warehouse_stock.json"] = table_file("warehouse_stock.json", wh, {"as_of": "2025-12-31", "grain": "material x storage location (one location per material)"})
    # ---- stock monthly
    sm = raw("stock_monthly"); sm["uom"] = sm.material_id.map(m.set_index("material_id").uom)
    files["stock_monthly.json"] = table_file("stock_monthly.json", sm, {"grain": "material x month-end 2022-01..2025-12"})
    CHK["stock_monthly_first"] = str(sm.snapshot_date.min()); CHK["stock_monthly_last"] = str(sm.snapshot_date.max())
    # reconcile: Dec-2025 closing value vs classification value
    dec = sm[sm.snapshot_date == "2025-12-31"].merge(m[["material_id", "unit_cost_inr", "available_qty"]], on="material_id")
    CHK["dec25_closing_qty_vs_available_qty_maxdiff"] = float((dec.closing_qty - dec.available_qty).abs().max())

    # ---- inventory summary
    def agg(keys):
        g = st.groupby(keys).agg(materials=("material_id", "count"), qty=("available_qty", "sum"), value_inr=("inventory_value_inr", "sum"),
                                 excess_qty=("excess_qty", "sum"), excess_value_inr=("excess_value_inr", "sum")).reset_index()
        return g
    summ = []
    for dim, keys in [("total", ["uom"]), ("idle_band_rule", ["idle_band_rule", "uom"]), ("status_rule", ["status_rule", "uom"]),
                      ("material_type", ["material_type", "uom"]), ("material_group", ["material_group", "uom"]),
                      ("criticality", ["criticality", "uom"]), ("storage_location_id", ["storage_location_id", "uom"]),
                      ("insurance_spare_flag", ["insurance_spare_flag", "uom"])]:
        g = agg(keys)
        for r_ in g.itertuples(index=False):
            d = r_._asdict()
            key = d[keys[0]] if dim != "total" else "ALL"
            summ.append([dim, key, d["uom"], d["materials"], d["qty"], d["value_inr"], d["excess_qty"], d["excess_value_inr"]])
    sdf = pd.DataFrame(summ, columns=["dimension", "key", "uom", "materials", "qty", "value_inr", "excess_qty", "excess_value_inr"])
    files["inventory_summary.json"] = table_file("inventory_summary.json", sdf, {"as_of": "2025-12-31",
        "note": "stock lines only (no-stock codes excluded); quantities are never added across units, each row carries its uom; value_inr adds across units"})
    CHK["summary_total_value_inr"] = round(float(sdf[sdf.dimension == "total"].value_inr.sum()), 2)
    for d_ in ["idle_band_rule", "status_rule", "material_type", "material_group", "criticality", "storage_location_id"]:
        CHK[f"summary_{d_}_value_sum"] = round(float(sdf[sdf.dimension == d_].value_inr.sum()), 2)

    # ---- reorder
    rec = small("reorder")
    rec["uom"] = rec.material_id.map(m.set_index("material_id").uom)
    rec = rec.merge(m[["material_id", "criticality", "idle_band_rule", "status_rule", "unit_cost_inr"]], on="material_id", how="left")
    rcols = ["recommendation_id", "as_of_date", "material_id", "uom", "criticality", "idle_band_rule", "status_rule", "available_qty", "open_pr_qty",
             "open_po_qty", "safety_stock_qty", "reorder_point_qty", "max_stock_qty", "min_order_qty", "order_multiple", "recommended_pr_date",
             "recommended_qty", "estimated_value_inr", "priority", "recommendation_reason", "shutdown_id", "shutdown_material_flag"]
    files["reorder.json"] = table_file("reorder.json", rec, {"as_of": "2025-12-31", "note": "source recommendations as published; T3 recomputes under the briefed rules"}, rcols)
    CHK["reorder_rows"] = int(len(rec)); CHK["reorder_recommended_value_inr"] = round(float(rec.estimated_value_inr.sum()), 2)

    # ---- plan vs actual
    pv = small("plan_vs_actual")
    pv["uom"] = None
    pv["variance_check_inr"] = (pv.plan_value_inr - pv.actual_po_value_inr).round(2)
    bad = (pv.variance_check_inr - pv.variance_inr).abs() > 1.0
    CHK["plan_vs_actual_rows"] = int(len(pv)); CHK["plan_variance_mismatch_rows"] = int(bad.sum())
    pv["variance_inr"] = pv.variance_check_inr  # Variance = Plan - PO (+ = under plan)
    pv["variance_pct"] = (pv.variance_inr / pv.plan_value_inr * 100).round(2)
    pv["fiscal_year"] = pd.to_datetime(pv.calendar_month + "-01").map(fy)
    pv = pv.drop(columns=["uom"])
    files["plan_vs_actual.json"] = table_file("plan_vs_actual.json", pv, {"definition": "Variance = Plan - PO (positive = under plan)", "unit": "INR (value rows, no quantity)"},
        ["calendar_month", "fiscal_year", "material_group", "material_type", "shutdown_driven", "plan_basis_value_inr", "manual_override_inr", "plan_value_inr", "actual_po_value_inr", "actual_gr_value_inr", "variance_inr", "variance_pct"])

    # ---- consumption daily (dense)
    c = raw("consumption"); c["posting_date"] = pd.to_datetime(c.posting_date)
    days = pd.date_range("2022-01-01", "2025-12-31")
    mids = sorted(c.material_id.unique())
    idx = pd.MultiIndex.from_product([days, mids], names=["posting_date", "material_id"])
    d = c.set_index(["posting_date", "material_id"]).reindex(idx, fill_value=0).reset_index()
    d["uom"] = d.material_id.map(m.set_index("material_id").uom)
    d["date"] = d.posting_date
    d = d.rename(columns={"issue_261_qty": "issue_261", "return_262_qty": "return_262", "net_consumption_qty": "net_consumption"})
    CHK["consumption_raw_rows"] = int(len(c)); CHK["consumption_dense_rows"] = int(len(d))
    CHK["consumption_net_total_raw"] = float(c.net_consumption_qty.sum()); CHK["consumption_net_total_published"] = float(d.net_consumption.sum())
    CHK["consumption_net_identity_maxdiff"] = float((d.issue_261 - d.return_262 - d.net_consumption).abs().max())
    CHK["consumption_materials"] = len(mids); CHK["consumption_first"] = "2022-01-01"; CHK["consumption_last"] = "2025-12-31"
    files["consumption_daily.json"] = table_file("consumption_daily.json", d, {"grain": "material x day, dense 2022-01-01..2025-12-31, 0 where none",
        "net": "net_consumption = issue_261 - return_262; trim leading zeros before first_use_date (see materials) for modelling"},
        ["date", "material_id", "uom", "issue_261", "return_262", "net_consumption"])
    return files, mats, CHK, MISM


if __name__ == "__main__":
    f, _, chk, mm = main()
    print({k: (v["rows"], v["bytes"]) for k, v in f.items()}); print(chk); print(len(mm))
