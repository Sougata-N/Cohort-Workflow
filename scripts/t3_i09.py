"""Insight 9: ROP history; suggested ROP/SS vs current, flag > 10%."""
from t3_common import *
from statistics import NormalDist
norm = NormalDist()
m = stock_lines().set_index("material_id")
h = tbl("rop_history"); h["change_date"] = pd.to_datetime(h.change_date)
h["recalc_pct"] = (h.new_reorder_point_qty - h.old_reorder_point_qty) / h.old_reorder_point_qty * 100
h["flag_gt_10"] = h.recalc_pct.abs() > 10 + 1e-9
h["published_pct_agrees"] = (h.recalc_pct - h.change_pct).abs() < 0.05
c = tbl("consumption_daily"); c["date"] = pd.to_datetime(c.date)
d25 = c[c.date >= "2025-01-01"].groupby("material_id").net_consumption.agg(["mean", "std"])
lt = tbl("lead_times"); g = lt.groupby("material_id")
ltm = g.apply(lambda x: np.average(x.lead_mean_days, weights=x.po_count)); lts = g.apply(lambda x: np.nanmax([np.nanmean(x.lead_std_days), 0]))
lt_n = g.po_count.sum()
Z = {"DESIRABLE": norm.inv_cdf(.90), "ESSENTIAL": norm.inv_cdf(.95), "VITAL": norm.inv_cdf(.99)}
rows = []
for mid, r in m.iterrows():
    mu, sd = d25.loc[mid, "mean"], d25.loc[mid, "std"]
    L, sL = float(ltm.get(mid, r.planned_delivery_days)), float(lts.get(mid, 0) or 0)
    z = Z[r.criticality]
    ss = z * math.sqrt(L * sd ** 2 + (mu * sL) ** 2)
    rop = mu * L + ss
    ss_cur, rop_cur = r.safety_stock_plant, r.reorder_point_plant
    pct = lambda a, b: (a - b) / b * 100 if b else None
    rows.append([mid, r.uom, r.criticality, mu, sd, L, sL, z, ss, ss_cur, pct(ss, ss_cur), rop, rop_cur, pct(rop, rop_cur),
                 abs(pct(ss, ss_cur) or 0) > 10, abs(pct(rop, rop_cur) or 0) > 10, (rop - rop_cur) * r.unit_cost_inr])
s = pd.DataFrame(rows, columns=["material_id", "uom", "criticality", "avg_daily_2025", "std_daily_2025", "lead_mean_days", "lead_std_days", "z",
                                "suggested_ss_qty", "current_ss_qty", "ss_diff_pct", "suggested_rop_qty", "current_rop_qty", "rop_diff_pct",
                                "flag_ss_gt_10", "flag_rop_gt_10", "rop_diff_value_inr"])
s["reviewed_in_2025"] = s.material_id.isin(h[h.change_date >= "2025-01-01"].material_id)
s["last_rop_change"] = s.material_id.map(h.groupby("material_id").change_date.max().dt.strftime("%Y-%m-%d"))
print(len(h), h.flag_gt_10.sum(), (~h.published_pct_agrees).sum(), s.flag_rop_gt_10.sum(), s.flag_ss_gt_10.sum(), s.reviewed_in_2025.sum())
hh = h.copy(); hh["change_date"] = hh.change_date.dt.strftime("%Y-%m-%d")
save(9, "ROP history; suggested ROP / safety stock vs current (flag > 10%)", "Rule + Prediction",
     {"history_totals": {"changes": len(h), "flagged_gt_10": int(h.flag_gt_10.sum()), "materials_changed": int(h.material_id.nunique()), "pct_mismatch_vs_published": int((~h.published_pct_agrees).sum())},
      "formula": "SS = z x sqrt(LT x sd_daily^2 + (mean_daily x sd_LT)^2); ROP = mean_daily x LT + SS; 2025 daily net demand; lead time from PO to first GR; z by criticality (DESIRABLE 90%, ESSENTIAL 95%, VITAL 99%)",
      "history": frame(hh), "suggestions": frame(s), "suggestion_totals": {"rop_flagged": int(s.flag_rop_gt_10.sum()), "ss_flagged": int(s.flag_ss_gt_10.sum()), "items": len(s), "reviewed_in_2025": int(s.reviewed_in_2025.sum())}},
     "ROP change history and a statistical suggested ROP/SS per item vs the current plant parameter, flagged where > 10%.",
     ["History is a Rule result (recomputed % and flag); suggestions are model-based and advisory.", "* Service levels by criticality are assumed; HZL to confirm.",
      "Single-PO suppliers have no lead-time spread: sd_LT treated as 0."])
