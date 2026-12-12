"""Insight 8: MRP Eligible if used in >= 9 of the last 12 months AND active, else Manual; months used + trend."""
from t3_common import *
m = stock_lines().set_index("material_id")
c = tbl("consumption_daily"); c["date"] = pd.to_datetime(c.date)
c["ym"] = c.date.dt.to_period("M")
mo = c.groupby(["material_id", "ym"]).net_consumption.sum().unstack(fill_value=0)
last12 = [pd.Period(f"2025-{i:02d}") for i in range(1, 13)]; prev12 = [pd.Period(f"2024-{i:02d}") for i in range(1, 13)]
L = mo[last12]; P = mo[prev12]
rows = []
for mid, r in m.iterrows():
    used = int((L.loc[mid] > 0).sum()); used_prev = int((P.loc[mid] > 0).sum())
    q1, q4 = L.loc[mid].iloc[:3].sum(), L.loc[mid].iloc[9:].sum()
    h1, h2 = L.loc[mid].iloc[:6].sum(), L.loc[mid].iloc[6:].sum()
    yoy = (L.loc[mid].sum() / P.loc[mid].sum() - 1) * 100 if P.loc[mid].sum() > 0 else None
    trend = "No demand" if L.loc[mid].sum() <= 0 else "Falling" if h1 > 0 and h2 / h1 < 0.85 else "Rising" if h1 > 0 and h2 / h1 > 1.15 else "Stable"
    cls = "Eligible" if used >= 9 and r.idle_band_rule == "ACTIVE" else "Manual"
    why = f"used in {used}/12 months of 2025; band {r.idle_band_rule}" + ("" if cls == "Eligible" else (" (band not ACTIVE)" if used >= 9 else " (< 9 months)"))
    rows.append([mid, r.uom, r.material_type, r.idle_band_rule, used, used_prev, cls, trend, h1, h2, yoy, why, r.get("forecast_method")])
a = pd.DataFrame(rows, columns=["material_id", "uom", "material_type", "idle_band_rule", "months_used_of_12", "months_used_prior_12", "mrp_class", "trend",
                                "qty_h1_2025", "qty_h2_2025", "yoy_pct", "reason", "master_forecast_method"])
print(a.mrp_class.value_counts().to_dict(), a.trend.value_counts().to_dict())
save(8, "MRP eligibility: Eligible if used >= 9 of 12 months and active, else Manual", "Rule",
     {"window": "2025-01..2025-12 (12 months to the as-of date); 'used' = net consumption > 0 in the month", "totals": {k: int(v) for k, v in a.mrp_class.value_counts().items()},
      "trend_rule": "H2 vs H1 2025 net qty: < 0.85 Falling, > 1.15 Rising, else Stable*", "materials": frame(a)},
     "MRP Eligible / Manual per stock line with months used and trend.",
     ["Rule result; trend thresholds are assumed*.", "Net consumption = movement 261 minus 262."])
