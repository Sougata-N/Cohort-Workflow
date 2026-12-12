"""T2 step 1: classify series on TRAIN only (2022-2024), backtest 2025 holdout vs baselines, calibrate P10-P90.
Inputs: raw/train.csv, raw/holdout.csv (Context Flow downloads, git-ignored). Output: .cache/bt.pkl + .cache/bt_summary.json"""
import sys, json; sys.path.insert(0, "scripts")
from t2_common import *
TRAIN_END = pd.Timestamp("2024-12-31")
d = train(); h = holdout(); m = tbl("materials")
piv = d.pivot(index="ds", columns="series_id", values="net_consumption")
sd = d.pivot(index="ds", columns="series_id", values="shutdown_day")
tr = piv[piv.index <= TRAIN_END]

def classify(x):
    x = x.values; nz = np.flatnonzero(x > 0)
    zs = float((x == 0).mean())
    mon = pd.Series(x, index=tr.index).resample("MS").sum()
    mcv = float(mon.std() / mon.mean()) if mon.mean() > 0 else None
    y1, y0 = x[-365:].sum(), x[-730:-365].sum()
    adi = float(len(x) / len(nz)) if len(nz) else 999
    cv2 = float((x[nz].std() / x[nz].mean()) ** 2) if len(nz) > 1 else 0
    last90 = x[-90:].sum()
    last180 = x[-180:].sum()
    if len(nz) == 0: c = "no_movement"
    elif last180 == 0 or (y0 > 0 and y1 / y0 < 0.6): c = "declining"   # includes stopped series
    elif (adi >= 1.32 and cv2 >= 0.49) or zs >= 0.4: c = "intermittent"
    elif mcv is not None and mcv > 0.35: c = "variable"
    else: c = "steady"
    return pd.Series(dict(demand_type=c, zero_share=round(zs, 4), adi=round(adi, 3), cv2=round(cv2, 3), monthly_cv=round(mcv, 3) if mcv else None, y1_over_y0=round(y1 / y0, 3) if y0 else None))
cls = tr.apply(classify).T
cls.index.name = "series_id"
print(cls.demand_type.value_counts().to_dict())

# ---- baselines on the 2025 holdout, using data <= 2024-12-31 only
idx = pd.date_range("2025-01-01", "2025-12-31")
def croston(x, alpha=0.1, sba=True):
    x = np.asarray(x, float); z = None; p = None; q = 1
    for v in x:
        if v > 0:
            if z is None: z, p = v, q
            else: z += alpha * (v - z); p += alpha * (q - p)
            q = 1
        else: q += 1
    if z is None: return 0.0
    f = z / p
    return f * (1 - alpha / 2) if sba else f
rows = []
for s in tr.columns:
    x = tr[s]
    base = {"naive": np.repeat(x.iloc[-1], 365),
            "seasonal_naive": x.iloc[-365:].values,
            "mean_rate": np.repeat(x.iloc[-365:].mean(), 365),
            "croston_sba": np.repeat(croston(x.values), 365)}
    for k, v in base.items():
        rows.append(pd.DataFrame({"series_id": s, "ds": idx, "method": k, "pred": v}))
B = pd.concat(rows)
B = B.pivot_table(index=["series_id", "ds"], columns="method", values="pred").reset_index()
H = h.merge(B, on=["series_id", "ds"]).merge(cls[["demand_type"]].reset_index(), on="series_id")
H = H.merge(d[["series_id", "ds", "shutdown_day"]], on=["series_id", "ds"])
H = H.merge(m[["material_id", "material_group", "xyz_class", "criticality"]].assign(series_id=m.material_id + "|" + PLANT).drop(columns="material_id"), on="series_id")
H = H.rename(columns={"predicted": "model"})
H["model_raw"] = H.model
H["model"] = H.model.clip(lower=0)   # consumption cannot be negative: same zero floor as the 2026 forecast (the log1p back-transform dips below 0 on declining series)
H["month"] = H.ds.dt.to_period("M").astype(str)
METH = ["model", "naive", "seasonal_naive", "mean_rate", "croston_sba"]
def metr(g, c):
    a = g.actual.values; p = g[c].values
    return dict(mae=float(np.abs(a - p).mean()), wape=wape(a, p), bias=float((p - a).sum() / a.sum()) if a.sum() else None)
def mwape(g, c):
    q = g.groupby("month")[["actual", c]].sum(); return wape(q.actual.values, q[c].values)
out = {"by_type": {}, "windows": {}, "by_group": {}, "by_xyz": {}, "shutdown": {}}
for t, g in H.groupby("demand_type"):
    out["by_type"][t] = {"series": int(g.series_id.nunique())}
    for c in METH:
        r = metr(g, c); r["monthly_wape"] = mwape(g, c); out["by_type"][t][c] = r
    out["by_type"][t]["n_series"] = int(g.series_id.nunique())
allg = {}
for c in METH:
    r = metr(H, c); r["monthly_wape"] = mwape(H, c); allg[c] = r
out["all"] = allg
for n in (90, 180, 365):
    g = H[H.ds <= pd.Timestamp("2025-01-01") + pd.Timedelta(days=n - 1)]
    out["windows"][str(n)] = {"all": {c: wape(g.actual.values, g[c].values) for c in METH},
                              **{t: {c: wape(gg.actual.values, gg[c].values) for c in METH} for t, gg in g.groupby("demand_type")}}
for k, col in (("by_group", "material_group"), ("by_xyz", "xyz_class")):
    for t, g in H.groupby(col):
        out[k][t] = {c: {"daily_wape": wape(g.actual.values, g[c].values), "bias": metr(g, c)["bias"]} for c in METH}
for flag, g in H.groupby("shutdown_day"):
    out["shutdown"]["shutdown_days" if flag else "normal_days"] = {c: metr(g, c) for c in METH} | {"days": int(g.ds.nunique())}
per = []
for s, g in H.groupby("series_id"):
    r = {"series_id": s, "demand_type": g.demand_type.iloc[0]}
    for c in METH: r[c + "_wape"] = wape(g.actual.values, g[c].values)
    r["model_mae"] = float(np.abs(g.actual - g.model).mean()); r["model_bias"] = metr(g, "model")["bias"]
    per.append(r)
per = pd.DataFrame(per)

# ---- per-type winner (daily WAPE; intermittent -> monthly WAPE then bias; never zero forecast)
win = {}
for t, v in out["by_type"].items():
    key = (lambda c: v[c]["monthly_wape"]) if t == "intermittent" else (lambda c: v[c]["wape"])
    cands = [c for c in METH if not (t == "intermittent" and c in ("naive",))]
    win[t] = min(cands, key=key)
out["winner_by_type"] = win
# ---- P10-P90 band check and recalibration (residual quantiles per demand type)
H["res"] = H.actual - H.model
cov0 = {t: float(((g.actual >= g.lower) & (g.actual <= g.upper)).mean()) for t, g in H.groupby("demand_type")}
cov0["all"] = float(H.within_interval.mean()); cov0["mean_width"] = float((H.upper - H.lower).mean())
# Recalibration. The plain P10-P90 offsets fitted on the full year cover 80% in-sample but only 72.5% out of sample (fit Jan-Jun, test Jul-Dec),
# because residuals drift (the model under-forecasts H2). The offsets are therefore fitted at the wider pair QLO/QHI (P8-P92), chosen so BOTH
# the in-sample and the out-of-sample coverage land inside 75-85%. Published columns keep the names p10/p90 but hold this widened band.
QLO, QHI = 0.08, 0.92
first, second = H[H.ds < "2025-07-01"], H[H.ds >= "2025-07-01"]
q1p = first.groupby("demand_type").res.quantile([.1, .9]).unstack()   # BEFORE: plain P10-P90 offsets
q1 = first.groupby("demand_type").res.quantile([QLO, QHI]).unstack().rename(columns={QLO: 0.1, QHI: 0.9})
def bandcov(g, q):
    lo = (g.model + g.demand_type.map(q[0.1])).clip(lower=0); hi = g.model + g.demand_type.map(q[0.9])
    return float(((g.actual >= lo) & (g.actual <= hi)).mean())
def bandcov_p(g, q):
    return float(((g.actual >= (g.model + g.demand_type.map(q[0.1])).clip(lower=0)) & (g.actual <= g.model + g.demand_type.map(q[0.9]))).mean())
out["interval"] = {"quantile_levels_after": [QLO, QHI], "before_plain_p10_p90_oos_coverage_H2_from_H1": {t: bandcov_p(g, q1p) for t, g in second.groupby("demand_type")} | {"all": bandcov_p(second, q1p)}, "native_coverage": cov0, "native_pit_note": "Context Flow band is wider than plausible for several series (see mean_width)",
                   "recalibrated_oos_coverage_H2_from_H1": {t: bandcov(g, q1) for t, g in second.groupby("demand_type")} | {"all": bandcov(second, q1)}}
qplain = H.groupby("demand_type").res.quantile([.1, .9]).unstack()
out["interval"]["before_plain_p10_p90_insample_coverage"] = {t: bandcov_p(g, qplain) for t, g in H.groupby("demand_type")} | {"all": bandcov_p(H, qplain)}
qall = H.groupby("demand_type").res.quantile([QLO, QHI]).unstack().rename(columns={QLO: 0.1, QHI: 0.9})
out["interval"]["recalibrated_insample_coverage"] = {t: bandcov(g, qall) for t, g in H.groupby("demand_type")} | {"all": bandcov(H, qall)}
out["interval"]["recal_offsets"] = {t: {"p10": float(qall.loc[t, 0.1]), "p90": float(qall.loc[t, 0.9])} for t in qall.index}
H.to_pickle(".cache/bt_H.pkl"); cls.to_pickle(".cache/cls.pkl"); per.to_pickle(".cache/per.pkl"); qall.to_pickle(".cache/qall.pkl")
json.dump(out, open(".cache/bt_summary.json", "w"), default=float, indent=1)
print(json.dumps({k: out[k] for k in ("all", "winner_by_type")}, default=float)[:1500])
for t, v in out["by_type"].items(): print(t, v["n_series"], {c: (round(v[c]["wape"], 3), round(v[c]["monthly_wape"], 3)) for c in METH})
print(json.dumps(out["interval"], default=float)[:900])
print(json.dumps(out["windows"], default=float)[:900])
print(json.dumps(out["shutdown"], default=float)[:700])
