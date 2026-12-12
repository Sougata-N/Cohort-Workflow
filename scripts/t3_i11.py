"""Insight 11: savings - current vs advised quantity, PR count, 8%/yr holding cost."""
from t3_common import *
RATE = 0.08
m = stock_lines().set_index("material_id")
i5 = json.load(open(OUTF))["insights"]["5"]["materials"]; adv = pd.DataFrame(i5["rows"], columns=i5["columns"]).set_index("material_id")
# advised quantity: overstock items are advised down to max stock (excess = above max); every other item stays at its current quantity
m["advised_qty"] = np.where(m.status_rule == "OVERSTOCK", m.max_stock_plant, m.available_qty)
m["reduction_qty"] = (m.available_qty - m.advised_qty).clip(lower=0)
m["reduction_value_inr"] = m.reduction_qty * m.unit_cost_inr
m["holding_saving_inr_yr"] = m.reduction_value_inr * RATE
f = tbl("forecast"); ann = f.groupby("material_id").adjusted_qty.apply(lambda s: s.clip(lower=0).sum())
pr = tbl("purchase_requisitions"); pr = pr[(pr.status != "CANCELLED") & (pr.request_date >= "2025-01-01") & (pr.request_date <= "2025-12-31")]
cur = pr.groupby("material_id").size()
rows = []
for mid, r in m.iterrows():
    cyc = None
    if mid in adv.index and mid in ann.index:
        a = adv.loc[mid]; per = a.max_stock_qty - a.reorder_point_qty  # quantity ordered per cycle under order-up-to-max
        per = max(per, a.min_order_qty or 0)
        per = math.ceil(per / (a.order_multiple or 1)) * (a.order_multiple or 1)
        cyc = int(math.ceil(ann[mid] / per)) if per > 0 and ann[mid] > 0 else 0
    rows.append([mid, r.uom, r.status_rule, r.available_qty, r.advised_qty, r.reduction_qty, r.unit_cost_inr, r.reduction_value_inr,
                 r.holding_saving_inr_yr, int(cur.get(mid, 0)), cyc])
s = pd.DataFrame(rows, columns=["material_id", "uom", "status_rule", "current_qty", "advised_qty", "reduction_qty", "unit_cost_inr", "reduction_value_inr",
                                "holding_saving_inr_yr", "prs_2025_actual", "prs_2026_advised_cycles"])
s["pr_count_change"] = s.prs_2026_advised_cycles - s.prs_2025_actual
sc = s[s.prs_2026_advised_cycles.notna()]
tot = {"holding_rate_pct_per_year": 8, "reduction_value_inr": float(s.reduction_value_inr.sum()), "holding_saving_inr_yr": float(s.holding_saving_inr_yr.sum()),
       "items_reduced": int((s.reduction_qty > 0).sum()), "prs_2025_actual_all": int(s.prs_2025_actual.sum()),
       "prs_2025_actual_comparable_items": int(sc.prs_2025_actual.sum()), "prs_2026_advised_comparable_items": int(sc.prs_2026_advised_cycles.sum()),
       "comparable_items": len(sc), "pr_processing_cost_saving_inr": "Not available - no cost per PR in the source"}
print(tot)
save(11, "Savings: current vs advised quantity, PR count, 8%/yr holding cost", "Rule + Prediction",
     {"basis": ["advised quantity = max stock for overstock items (excess only), current quantity otherwise", "holding saving = reduction value x 8% per year*",
                "PR count: 2025 actual non-cancelled PRs vs 2026 advised cycles = ceil(annual adjusted forecast / order qty per cycle); order qty = max - ROP, at least MOQ, rounded to multiple*; comparable items = active, non-overstock items with a forecast"],
      "totals": tot, "materials": frame(s)},
     "Holding-cost saving at 8%/yr from bringing overstock down to max, and PR count now vs advised.",
     ["* 8%/yr holding rate is as briefed, HZL to confirm; quantities are not added across UoM, INR is.", "Illustrative potential, not realised savings (simulated data).",
      "PR processing cost saving: Not available."])
