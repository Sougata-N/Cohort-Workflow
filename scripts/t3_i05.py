"""Insight 5: PR advice for active, non-overstock items: date stock+pipeline hits ROP, qty to max (MOQ, multiple), Raise now."""
from t3_common import *
m = stock_lines().set_index("material_id")
m = m[(m.idle_band_rule == "ACTIVE") & (m.status_rule != "OVERSTOCK")]
f = tbl("forecast"); f["ds"] = pd.to_datetime(f.ds)
fq = {k: g.set_index("ds").adjusted_qty.clip(lower=0) for k, g in f.groupby("material_id")}
po = tbl("open_pos"); po["due"] = pd.to_datetime(po.promised_delivery_date)
pol = tbl("purchase_orders"); pol["po_date"] = pd.to_datetime(pol.po_date)
cd = tbl("consumption_daily"); cd["date"] = pd.to_datetime(cd.date)
lt = tbl("lead_times"); ltm = lt.groupby("material_id").apply(lambda g: np.average(g.lead_mean_days, weights=g.po_count))
sdm = tbl("shutdown_materials"); sdm = sdm[sdm.status == "PLANNED"]
pr = tbl("purchase_requisitions"); prt = pr.groupby("material_id").pr_type.agg(lambda s: s.value_counts().index[0])
days = pd.date_range("2026-01-01", "2026-12-31")
rows = []
for mid, r in m.iterrows():
    dem = fq[mid].reindex(days).fillna(0) if mid in fq else pd.Series(r.avg_daily_demand_2025_plant or 0.0, index=days)
    basis = "adjusted forecast" if mid in fq else "2025 average daily rate (no forecast series)*"
    pos0 = r.available_qty + po[po.material_id == mid].open_qty.sum()
    arr = po[po.material_id == mid].groupby("due").open_qty.sum().reindex(days).fillna(0)
    arr.iloc[0] += po[(po.material_id == mid) & (po.due < days[0])].open_qty.sum() * 0  # overdue lines are already inside pos0
    path = pos0 - dem.cumsum()  # position = stock + open PO; PO arrival does not change position
    rop = r.reorder_point_plant; mx = r.max_stock_plant
    now_below = pos0 <= rop
    if now_below:
        # exact back-reconstruction: position(t-1) = position(t) - placed(t) + consumption(t)
        placed = pol[pol.material_id == mid].groupby("po_date").ordered_qty.sum()
        cons = cd[cd.material_id == mid].set_index("date").net_consumption
        p, d = pos0, pd.Timestamp("2025-12-31"); cross = d
        while d > pd.Timestamp("2022-01-01"):
            p = p - placed.get(d, 0) + cons.get(d, 0); d -= pd.Timedelta(days=1)
            if p > rop: break
            cross = d
        hit = cross; overdue = (pd.Timestamp("2025-12-31") - cross).days; flag = "Raise now"; qpos = pos0
    else:
        h = path[path <= rop]
        hit = h.index[0] if len(h) else None; overdue = 0; flag = "Scheduled" if hit is not None else "No PR in 2026"
        qpos = float(path.loc[hit]) if hit is not None else None
    q = None
    if qpos is not None:
        need = mx - qpos; q = 0 if need <= 0 else math.ceil(max(need, r.min_order_qty or 0) / (r.order_multiple or 1) - 1e-12) * (r.order_multiple or 1)
    lead = float(ltm.get(mid, r.planned_delivery_days)); due = hit + pd.Timedelta(days=lead) if hit is not None else None
    nsd = sdm[sdm.material_id == mid].planned_start_date.min() if (sdm.material_id == mid).any() else None
    typ = "ZSDN" if nsd is not None and hit is not None and pd.Timestamp(nsd) <= due + pd.Timedelta(days=30) else \
        "ZSPR" if r.shutdown_material_flag == "Y" else "ZSTD"
    rows.append([mid, r.uom, r.criticality, r.status_rule, r.available_qty, pos0 - r.available_qty, pos0, rop, r.safety_stock_plant, mx,
                 r.min_order_qty, r.order_multiple, flag, hit, overdue, q, None if q is None else q * r.unit_cost_inr, lead, due,
                 r.shutdown_material_flag, nsd, typ, prt.get(mid), basis])
cols = ["material_id", "uom", "criticality", "status_rule", "available_qty", "open_po_qty", "position_qty", "reorder_point_qty", "safety_stock_qty",
        "max_stock_qty", "min_order_qty", "order_multiple", "flag", "rop_hit_date", "days_overdue", "pr_qty", "pr_value_inr", "lead_mean_days",
        "expected_receipt_date", "shutdown_material_flag", "next_planned_shutdown_start", "advised_pr_type", "historical_main_pr_type", "demand_basis"]
a = pd.DataFrame(rows, columns=cols)
a["rop_hit_date"] = a.rop_hit_date.apply(lambda x: None if x is None or pd.isna(x) else pd.Timestamp(x).strftime("%Y-%m-%d"))
a["expected_receipt_date"] = a.expected_receipt_date.apply(lambda x: None if x is None or pd.isna(x) else pd.Timestamp(x).strftime("%Y-%m-%d"))
a["next_planned_shutdown_start"] = a.next_planned_shutdown_start.apply(lambda x: None if x is None or pd.isna(x) else str(x))
print(len(a), a.flag.value_counts().to_dict(), a.days_overdue.describe().to_dict(), a.advised_pr_type.value_counts().to_dict(), a.pr_value_inr.sum())
save(5, "PR advice: date stock + pipeline hits ROP, quantity to max (MOQ, multiple)", "Rule + Prediction",
     {"scope": "idle band ACTIVE and status not OVERSTOCK (rule-based); ROP/max are plant-level parameters", "totals": {"items": len(a), "raise_now": int((a.flag == "Raise now").sum()), "scheduled": int((a.flag == "Scheduled").sum()), "no_pr_in_2026": int((a.flag == "No PR in 2026").sum()), "pr_value_inr": float(a.pr_value_inr.sum())},
      "rules": ["position = available + open PO qty; hit date = first day projected position <= ROP (adjusted 2026 forecast)", "at/below ROP at 2025-12-31: Raise now; days overdue = days since position (stock+open PO) first fell to ROP, rebuilt exactly from PO placements and consumption",
                "qty = order up to max stock from the position at the hit date, at least MOQ, rounded up to order multiple", "PR type: ZSDN if a planned shutdown starts within 30 days of expected receipt; ZSPR if shutdown-flagged material; else ZSTD*"],
      "materials": frame(a)},
     "PR advice for active, non-overstock materials: Raise now with days overdue, or scheduled date.",
     ["Rule (status, Raise now, quantities) + Prediction (hit date uses the forecast).", "* PR-type advice and 30-day shutdown window are assumptions; HZL to confirm.", "Open PRs: none (all approved PRs already have POs), so pipeline = open POs."])
