"""Insight 15: now vs baseline (inventory, stock-outs, % PRs per advice, accuracy, WC, SM/NM/obsolete). Baseline = lowest month-end of the prior FY (FY2024-25)*."""
from t3_common import *
k = tbl("kpis"); k = k[k.kpi_code.isin(["GROSS_INVENTORY_VALUE_INR", "NON_MOVING_VALUE_INR", "SLOW_MOVING_VALUE_INR", "OBSOLETE_VALUE_INR", "STOCKOUT_LINES"])]
PRIOR = "FY2024-25"; NOW = "2025-12-31"
rows = []
for code, g in k.groupby("kpi_code"):
    pr = g[g.fiscal_year == PRIOR].sort_values("kpi_value").iloc[0]; now = g[g.snapshot_date == NOW].iloc[0]
    rows.append([code, pr.snapshot_date, float(pr.kpi_value), NOW, float(now.kpi_value), float(now.kpi_value - pr.kpi_value),
                 float((now.kpi_value / pr.kpi_value - 1) * 100) if pr.kpi_value else None])
c = pd.DataFrame(rows, columns=["metric", "baseline_month_end", "baseline", "now_date", "now", "change", "change_pct"])
m = stock_lines()
# working capital tied up = gross inventory value (receivables/payables not in the source): Not available
sm = tbl("stock_monthly"); sm["snapshot_date"] = pd.to_datetime(sm.snapshot_date)
fm = tbl("forecast_metrics"); al = fm[(fm.level == "all") & (fm.key == "all") & (fm.method == "model")].iloc[0]
i1 = json.load(open(OUTF))["insights"]["1"]["backtest_summary"]; b1 = pd.DataFrame(i1["rows"], columns=i1["columns"])
acc = {"demand_1_minus_wape_daily_2025_backtest": float(1 - al.daily_wape), "demand_1_minus_wape_monthly_2025_backtest": float(1 - al.monthly_wape),
       "inventory_projection_1_minus_wape_value": {r.month_end: float(1 - r.wape_value) for r in b1.itertuples()}}
body = {"baseline_rule": "lowest month-end value in the prior FY (FY2024-25), Apr 2024 - Mar 2025*", "comparison": frame(c),
        "working_capital": {"inventory_value_inr_now": float(m.inventory_value_inr.sum()), "note": "working capital = gross inventory value; payables/receivables are not in the source"},
        "accuracy": acc,
        "pct_prs_per_advice": "Not available - the advised PR quantities/dates start from 2025-12-31, so no past PR can be compared with advice yet",
        "stock_outs_note": "STOCKOUT_LINES = stock lines with zero available at the month-end"}
print(c.to_string())
save(15, "Now vs baseline: inventory, stock-outs, accuracy, working capital, SM/NM/obsolete", "Rule",
     body, "Current month-end value of each metric versus its lowest FY2024-25 month-end.",
     ["* Baseline = lowest prior-FY month-end, as the brief sets for KPIs 1-3; applied to all rows here, HZL to confirm.", "Accuracy rows are backtests (2025), not live results.",
      "% PRs per advice: Not available. Working capital: gross inventory value only."])
doc = json.load(open(OUTF))
doc["deferred"] = {"14": "KPIs - not in this step", "16": "Variable pay illustration - not in this step", "17": "POC and label scoring - not in this step"}
json.dump(doc, open(OUTF, "w"), separators=(",", ":"), allow_nan=False)
