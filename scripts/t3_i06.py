"""Insight 6: criticality High/Medium/Low + score: material AND equipment criticality, stockout risk, cover vs lead time, shutdown."""
from t3_common import *
m = stock_lines().set_index("material_id")
mn = tbl("maintenance"); mn = mn[mn.material_id.notna()]
pts = {"VITAL": 3, "ESSENTIAL": 2, "DESIRABLE": 1}
eq = mn.groupby("material_id").equipment_criticality.agg(lambda s: max(s, key=lambda x: pts[x]))
neq = mn.groupby("material_id").equipment_id.nunique()
lt = tbl("lead_times"); ltm = lt.groupby("material_id").apply(lambda g: np.average(g.lead_mean_days, weights=g.po_count))
req = tbl("requirement_forecast"); req = req[req.horizon_label == "31 Mar 2026"].set_index("material_id")
sd = tbl("shutdown_materials"); sdn = sd[sd.status == "PLANNED"].material_id.unique()
rows = []
for mid, r in m.iterrows():
    mp = pts[r.criticality]; ep = pts.get(eq.get(mid), 0)
    avg = r.avg_daily_demand_2025_plant or 0
    cover = r.available_qty / avg if avg > 0 else None
    lead = float(ltm.get(mid, r.planned_delivery_days))
    if r.status_rule in ("CRITICAL_SHORTAGE",): risk = 3
    elif r.status_rule == "UNDERSTOCK": risk = 2
    elif cover is not None and cover < lead: risk = 2
    elif cover is not None and cover < 1.5 * lead: risk = 1
    else: risk = 0
    cov_pts = 0 if cover is None else 2 if cover < lead else 1 if cover < 1.5 * lead else 0
    shut = 1 if (r.shutdown_material_flag == "Y" or mid in sdn) else 0
    fshort = 1 if (mid in req.index and req.loc[mid, "net_requirement_qty"] > 0) else 0
    # score 0-100: material crit 30, equipment crit 25, stockout risk 25, cover vs lead 10, shutdown 10
    score = mp / 3 * 30 + ep / 3 * 25 + risk / 3 * 25 + cov_pts / 2 * 10 + shut * 10
    band = "High" if score >= 65 else "Medium" if score >= 40 else "Low"
    why = f"material {r.criticality}; equipment {eq.get(mid, 'none linked')}; status {r.status_rule}; cover " + \
          (f"{cover:.0f}d vs lead {lead:.0f}d" if cover is not None else f"n/a (no 2025 demand) vs lead {lead:.0f}d") + ("; shutdown-linked" if shut else "")
    rows.append([mid, r.uom, r.material_group, r.criticality, eq.get(mid), int(neq.get(mid, 0)), r.status_rule, cover, lead,
                 shut, fshort, round(score, 1), band, why, r.inventory_value_inr])
a = pd.DataFrame(rows, columns=["material_id", "uom", "material_group", "material_criticality", "equipment_criticality_max", "equipment_count",
                                "status_rule", "cover_days", "lead_mean_days", "shutdown_linked", "forecast_net_shortage_q1_2026", "score", "rating", "reason", "inventory_value_inr"])
print(a.rating.value_counts().to_dict(), pd.crosstab(a.material_criticality, a.rating).to_dict())
save(6, "Criticality rating High/Medium/Low with score", "Rule",
     {"score": "0-100 = material criticality 30 + equipment criticality (highest linked via maintenance) 25 + stockout risk 25 (critical shortage 3, understock 2, cover < lead 2, cover < 1.5 x lead 1) + cover vs lead time 10 + shutdown link 10; High >= 65, Medium >= 40*",
      "totals": {k: int(v) for k, v in a.rating.value_counts().items()}, "materials": frame(a)},
     "Composite criticality score and rating per stock line, with reason.",
     ["* Weights and cut-offs are assumed; HZL to confirm.", "Rule-based; equipment criticality comes from maintenance orders (none linked = 0 points).",
      "Cover = available / 2025 average daily demand; lead time = PO-weighted mean from GR dates."])
