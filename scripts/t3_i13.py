"""Insight 13: budget vs actual (consumption, PR from budgets; PO, GR from plan_vs_actual), CY2024 and CY2025, by month/quarter/FYTD, category > group > type."""
from t3_common import *
b = tbl("budgets"); p = tbl("plan_vs_actual")
cat = tbl("categories").set_index("material_group").business_category
p["category_proposed"] = p.material_group.map(cat)
b["month"] = b.calendar_month; p["month"] = p.calendar_month
for d in (b, p):
    d["cy"] = d.month.str[:4].astype(int); d["q"] = d.cy.astype(str) + "-Q" + ((d.month.str[5:7].astype(int) - 1) // 3 + 1).astype(str)
    d["fy_month_no"] = (d.month.str[5:7].astype(int) - 4) % 12 + 1
KEYS = ["category_proposed", "material_group", "material_type"]
# four measures: Consumption + PR vs budget (variance = budget - actual); PO (vs plan, variance = plan - PO) + GR (vs plan, plan - GR)
m1 = b.rename(columns={"consumption_budget_inr": "budget", "actual_consumption_inr": "actual"}).assign(measure="Consumption")[KEYS + ["month", "cy", "q", "fiscal_year", "fy_month_no", "measure", "budget", "actual"]]
m2 = b.rename(columns={"pr_budget_inr": "budget", "actual_pr_inr": "actual"}).assign(measure="PR")[KEYS + ["month", "cy", "q", "fiscal_year", "fy_month_no", "measure", "budget", "actual"]]
m3 = p.rename(columns={"plan_value_inr": "budget", "actual_po_value_inr": "actual"}).assign(measure="PO")[KEYS + ["month", "cy", "q", "fiscal_year", "fy_month_no", "measure", "budget", "actual"]]
m4 = p.rename(columns={"plan_value_inr": "budget", "actual_gr_value_inr": "actual"}).assign(measure="GR")[KEYS + ["month", "cy", "q", "fiscal_year", "fy_month_no", "measure", "budget", "actual"]]
a = pd.concat([m1, m2, m3, m4]); a = a[a.cy.isin([2024, 2025])]
a["variance"] = a.budget - a.actual
# reconcile the budget file to the source rows (no loss in the long form)
assert abs(a[a.measure == "Consumption"].actual.sum() - b[b.cy.isin([2024, 2025])].actual_consumption_inr.sum()) < 1
assert abs(a[a.measure == "PO"].actual.sum() - p[p.cy.isin([2024, 2025])].actual_po_value_inr.sum()) < 1


def agg(keys):
    g = a.groupby(keys + ["measure"]).agg(budget_inr=("budget", "sum"), actual_inr=("actual", "sum"), variance_inr=("variance", "sum")).reset_index()
    g["variance_pct"] = g.variance_inr / g.budget_inr * 100
    return g


by_month = agg(["cy", "month"]); by_q = agg(["cy", "q"])
fytd = []
for cy in (2024, 2025):  # fiscal-year-to-date at each calendar month end: FY runs Apr-Mar, FYTD resets in April
    d = a[a.cy == cy].copy(); d["fy"] = d.fiscal_year
    for mo in sorted(d.month.unique()):
        s = a[(a.fiscal_year == d[d.month == mo].fiscal_year.iloc[0]) & (a.month <= mo)]
        for ms, g in s.groupby("measure"):
            fytd.append([mo, d[d.month == mo].fiscal_year.iloc[0], ms, g.budget.sum(), g.actual.sum(), g.variance.sum()])
fytd = pd.DataFrame(fytd, columns=["month", "fiscal_year", "measure", "budget_inr", "actual_inr", "variance_inr"]); fytd["variance_pct"] = fytd.variance_inr / fytd.budget_inr * 100
hier = agg(["cy", "category_proposed", "material_group", "material_type"])
top = hier.assign(abs_var=hier.variance_inr.abs()).sort_values("abs_var", ascending=False).head(12)
mx = {}
for _, r in top.iterrows():
    mm = a[(a.cy == r.cy) & (a.material_group == r.material_group) & (a.material_type == r.material_type) & (a.measure == r.measure)].sort_values("variance")
    w = mm.iloc[0] if r.variance_inr < 0 else mm.iloc[-1]
    mx[(r.cy, r.material_group, r.material_type, r.measure)] = (w.month, float(w.variance))
expl = []
for _, r in top.iterrows():
    wm, wv = mx[(r.cy, r.material_group, r.material_type, r.measure)]
    side = "over budget/plan" if r.variance_inr < 0 else "under budget/plan"
    expl.append([int(r.cy), r.measure, r.category_proposed, r.material_group, r.material_type, r.budget_inr, r.actual_inr, r.variance_inr, r.variance_pct,
                 f"{r.measure} is {abs(r.variance_pct):.0f}% {side} for the year; largest single month {wm} ({wv:,.0f} INR). "
                 "Cause is not in the data (budgets are synthetic); the variance is arithmetic only."])
expl = pd.DataFrame(expl, columns=["cy", "measure", "category", "material_group", "material_type", "budget_inr", "actual_inr", "variance_inr", "variance_pct", "explanation"])
tot = agg(["cy"])
print(tot.to_string()); print(expl.head(5)[["cy", "measure", "material_group", "variance_pct"]].to_string())
rn = lambda d: frame(d)
save(13, "Budget vs actual (consumption, PR, PO, GR), CY2024 and CY2025", "Rule",
     {"definitions": {"Consumption, PR": "budget from the budgets table; variance = budget - actual (+ = under budget)", "PO, GR": "plan from plan_vs_actual; Variance = Plan - PO (+ = under plan); GR variance = Plan - GR"},
      "levels": "category > material group > material type; warehouse level: Not available (source has no warehouse); material level: Not available (source is at group x type)",
      "totals_by_year": rn(tot), "by_month": rn(by_month), "by_quarter": rn(by_q), "fytd": rn(fytd), "hierarchy": rn(hier), "top_variances": rn(expl)},
     "Budget/plan vs actual by month, quarter and FYTD, by category, group and type; top variances explained.",
     ["Rule result on synthetic budget data (SYNTHETIC in source). Categories are PROPOSED, HZL to confirm*.", "Warehouse and material level: Not available.",
      "PR actual in budgets is value at current standard cost; PO/GR actual in plan_vs_actual is value from the PO lines.", "FYTD resets each April (FY Apr-Mar); CY2024 Jan-Mar sits in FY2023-24."])
