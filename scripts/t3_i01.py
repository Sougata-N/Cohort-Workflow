"""Insight 1: projected stock at the next three month-ends = stock + open PO due by then - forecast, min 0; backtested."""
from t3_common import *
m = stock_lines().set_index("material_id")
cf = cum_forecast("adjusted_qty")
po = tbl("open_pos"); po["due"] = pd.to_datetime(po.promised_delivery_date)
ME = [pd.Timestamp(x) for x in ("2026-01-31", "2026-02-28", "2026-03-31")]


def project(stock, pos, cum, base, ends):
    out = []
    for e in ends:
        # open PO lines already overdue at the base date are assumed to land in the first window (*assumed)
        due = pos[pos.due <= e].open_qty.sum()
        fc = float(cum.loc[:e].iloc[-1]) if cum is not None and len(cum) and cum.index[0] <= e else 0.0
        out.append((e, due, fc, max(0.0, stock + due - fc)))
    return out


rows = []
for mid, r in m.iterrows():
    for e, due, fc, p in project(r.available_qty, po[po.material_id == mid], cf.get(mid), ASOF, ME):
        rows.append([mid, r.uom, r.material_type, r.criticality, e.strftime("%Y-%m-%d"), r.available_qty, due, fc, p,
                     p * r.unit_cost_inr, "no forecast (non-moving/obsolete): demand 0" if mid not in cf else "adjusted forecast"])
cols = ["material_id", "uom", "material_type", "criticality", "month_end", "stock_qty", "open_po_due_qty",
        "forecast_qty_cum", "projected_qty", "projected_value_inr", "basis"]
proj = pd.DataFrame(rows, columns=cols)
proj["zero_floored"] = (proj.stock_qty + proj.open_po_due_qty - proj.forecast_qty_cum) < 0

# ---- backtest Oct-Dec 2025: from 2025-09-30 using only what was known then (open POs at that date, 2022-24 model) ----
sm = tbl("stock_monthly"); sm["snapshot_date"] = pd.to_datetime(sm.snapshot_date)
pol = tbl("purchase_orders"); pol["po_date"] = pd.to_datetime(pol.po_date); pol["due"] = pd.to_datetime(pol.promised_delivery_date)
gr = tbl("goods_receipts"); gr["posting_date"] = pd.to_datetime(gr.posting_date)
hb = tbl("forecast_holdout"); hb["ds"] = pd.to_datetime(hb.ds)
B = pd.Timestamp("2025-09-30"); BE = [pd.Timestamp(x) for x in ("2025-10-31", "2025-11-30", "2025-12-31")]
recd = gr[gr.posting_date <= B].groupby(["po_number", "po_item"]).received_qty.sum().rename("rec_b")
op = pol[pol.po_date <= B].merge(recd, on=["po_number", "po_item"], how="left").fillna({"rec_b": 0})
op["open_b"] = (op.ordered_qty - op.rec_b).clip(lower=0); op = op[op.open_b > 0]
bt = []
for mid in m.index:
    s0 = sm[(sm.material_id == mid) & (sm.snapshot_date == B)].closing_qty
    if s0.empty: continue
    h = hb[hb.material_id == mid].set_index("ds").chosen_qty.clip(lower=0)
    cum = h.loc[B + pd.Timedelta(days=1):].cumsum() if len(h) else None
    pos = op[op.material_id == mid]
    for e in BE:
        due = pos[pos.due <= e].open_b.sum()
        fc = float(cum.loc[:e].iloc[-1]) if cum is not None and len(cum) else 0.0
        a = sm[(sm.material_id == mid) & (sm.snapshot_date == e)].closing_qty.iloc[0]
        p = max(0.0, s0.iloc[0] + due - fc)
        bt.append([mid, m.loc[mid, "uom"], e.strftime("%Y-%m-%d"), float(s0.iloc[0]), due, fc, p, float(a), p - a,
                   m.loc[mid, "unit_cost_inr"]])
bt = pd.DataFrame(bt, columns=["material_id", "uom", "month_end", "start_qty", "open_po_due_qty", "forecast_qty_cum",
                               "predicted_qty", "actual_qty", "error_qty", "unit_cost_inr"])
summ = []
for e, g in bt.groupby("month_end"):
    v = g.actual_qty * g.unit_cost_inr
    summ.append([e, len(g), (g.error_qty.abs() * g.unit_cost_inr).sum() / v.sum(), (g.error_qty * g.unit_cost_inr).sum() / v.sum(),
                 float((g.error_qty.abs() <= 0.2 * g.actual_qty.clip(lower=1)).mean()), v.sum(), (g.predicted_qty * g.unit_cost_inr).sum()])
summ = pd.DataFrame(summ, columns=["month_end", "materials", "wape_value", "bias_value", "share_within_20pct", "actual_value_inr", "predicted_value_inr"])
print(summ.to_string())
tot = proj.groupby("month_end").agg(projected_value_inr=("projected_value_inr", "sum"), floored=("zero_floored", "sum")).reset_index()
tot["stock_value_inr"] = float((m.available_qty * m.unit_cost_inr).sum())
body = {"method": "projected = stock + open PO qty with promised date <= month-end - cumulative adjusted forecast (moving items; others 0), floored at 0 per material; overdue PO lines counted in the first window*",
        "month_ends": [e.strftime("%Y-%m-%d") for e in ME], "totals": frame(tot),
        "materials": frame(proj.drop(columns=["zero_floored"])), "backtest_origin": "2025-09-30; open POs known then; 2022-24 model; actual = stock_monthly closing",
        "backtest_summary": frame(summ), "backtest_materials": frame(bt.drop(columns=["unit_cost_inr"]))}
save(1, "Projected stock at next 3 month-ends (open PO + GR - forecast)", "Prediction", body,
     "Projected inventory per material for Jan/Feb/Mar 2026 month-ends; backtested on Oct-Dec 2025.",
     ["Prediction, not a rule result.", "* Overdue open POs assumed to arrive in the first window; HZL to confirm.",
      "Backtest uses the 2022-24 model forecast (holdout) and POs open at 2025-09-30."])
