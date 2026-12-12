"""Insight 4: Active -> SM/NM in 3/6/12 months with risk; backtest of each horizon to 2025-12-31 (prior data only)."""
from t3_common import *
m = stock_lines().set_index("material_id")
c = tbl("consumption_daily"); c["date"] = pd.to_datetime(c.date)
iss = c[c.issue_261 > 0][["material_id", "date", "issue_261"]]
band = lambda d: "ACTIVE" if d <= 90 else "SM" if d <= 180 else "NM" if d <= 365 else "OBSOLETE"
HZ = {3: 91, 6: 182, 12: 365}


def predict(T, H, mats):
    """Decline-ratio model from data <= T (no later data). ratio = mean daily net use over the last 90d / mean over the prior 275d.
    risk = clip((1.05 - ratio) / 0.5, 0, 1): peers hold ~1.0-1.1, a slide below 0.95 raises risk. Only items active at T (idle <= 90d)."""
    out = []
    cc = c[c.date <= T]
    for mid in mats:
        x = cc[cc.material_id == mid]; ix = iss[(iss.material_id == mid) & (iss.date <= T)]
        if ix.empty: continue
        d0 = (T - ix.date.max()).days
        if d0 > 90: continue
        r = x[x.date > T - pd.Timedelta(days=90)].net_consumption.mean()
        p = x[(x.date <= T - pd.Timedelta(days=90)) & (x.date > T - pd.Timedelta(days=365))].net_consumption.mean()
        ratio = float(r / p) if p and p > 0 else 1.0
        out.append((mid, d0, int((ix.date > T - pd.Timedelta(days=365)).sum()), round(ratio, 3), r, float(np.clip((1.05 - ratio) / 0.5, 0, 1))))
    return pd.DataFrame(out, columns=["material_id", "idle_days_at_origin", "issue_days_365", "decline_ratio", "avg_daily_90d", "risk_p"])


def actual_band(mid, E):
    x = iss[(iss.material_id == mid) & (iss.date <= E)]
    return band((E - x.date.max()).days) if len(x) else "OBSOLETE"


bt, cur = [], []
E = pd.Timestamp("2025-12-31")
for H, days in HZ.items():
    T0 = E - pd.DateOffset(months=H)  # backtest origin
    p = predict(T0, H, m.index)
    p["actual_band"] = [actual_band(k, E) for k in p.material_id]
    p["pred"] = p.risk_p >= 0.2; p["act"] = p.actual_band != "ACTIVE"
    tp, fp, fn = int((p.pred & p.act).sum()), int((p.pred & ~p.act).sum()), int((~p.pred & p.act).sum())
    bt.append([H, T0.strftime("%Y-%m-%d"), len(p), tp, fn, fp, tp / (tp + fp) if tp + fp else None, tp / (tp + fn) if tp + fn else None,
               float((p.risk_p[p.act]).mean()) if p.act.any() else None])
    p["horizon_months"] = H; p["origin"] = T0.strftime("%Y-%m-%d")
    cur.append(p[p.pred ^ p.act].assign(result=lambda d: np.where(d.pred, "false alarm", "missed")))
    # forward from the as-of date
    q = predict(E, H, m.index); q["horizon_months"] = H
    q["risk"] = np.where(q.risk_p >= 0.6, "High", np.where(q.risk_p >= 0.2, "Medium", "Low"))
    q["predicted_non_active"] = q.risk_p >= 0.2
    cur.append(q.assign(result="forecast")) if False else None
    bt[-1].append(int(q.predicted_non_active.sum()))
    globals()[f"fwd{H}"] = q
fwd = pd.concat([globals()[f"fwd{H}"] for H in HZ])
fwd = fwd[fwd.risk_p > 0].copy()
fwd["unit_cost_inr"] = fwd.material_id.map(m.unit_cost_inr); fwd["uom"] = fwd.material_id.map(m.uom)
fwd["available_qty"] = fwd.material_id.map(m.available_qty); fwd["value_at_risk_inr"] = fwd.available_qty * fwd.unit_cost_inr
fwd["criticality"] = fwd.material_id.map(m.criticality); fwd["demand_class"] = fwd.material_id.map(m.demand_class)
btd = pd.DataFrame(bt, columns=["horizon_months", "origin", "active_at_origin", "found", "missed", "false_alarms", "precision", "recall", "mean_risk_of_actuals", "forecast_flagged_now"])
errs = pd.concat([x for x in cur if "result" in x and x.result.isin(["false alarm", "missed"]).all()])
print(btd.to_string()); print(fwd.groupby("horizon_months").agg(n=("risk_p", "size"), flagged=("predicted_non_active", "sum"), v=("value_at_risk_inr", "sum")).to_string())
save(4, "Active items predicted to become SM/NM in 3/6/12 months, with risk", "Prediction",
     {"model": "per-item decline-ratio model (last 90d vs prior 275d daily use) from consumption up to the origin; risk = clip((1.05-ratio)/0.5,0,1); flagged at risk >= 0.2, High >= 0.6*; same score at every horizon (horizon-specific calibration not possible on 5-9 events)",
      "horizons_months": [3, 6, 12], "backtest_end": "2025-12-31", "backtest": frame(btd), "backtest_errors": frame(errs[["horizon_months", "origin", "material_id", "idle_days_at_origin", "risk_p", "actual_band", "result"]]),
      "forward_from_2025-12-31": frame(fwd[["material_id", "uom", "criticality", "demand_class", "horizon_months", "idle_days_at_origin", "issue_days_365", "decline_ratio", "risk_p", "risk", "predicted_non_active", "available_qty", "value_at_risk_inr"]])},
     "Per-horizon forward risk list from 2025-12-31 and a backtest (found / missed / false alarms) to 2025-12-31.",
     ["Prediction, not a rule result. * Model, 0.2 / 0.6 thresholds (fixed before the backtest was read, but seen once afterwards - treat as in-sample) and High/Med/Low cut-offs are assumptions; HZL to confirm.",
      "Backtest origins: 2025-09-30 (3m), 2025-06-30 (6m), 2024-12-31 (12m); only data up to each origin is used; actual band from issue history at 2025-12-31.",
      "Label scoring is not done in this step."])
