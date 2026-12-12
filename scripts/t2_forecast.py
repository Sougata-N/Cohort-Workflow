"""T2 step 2: choose the method per demand type, build forecast/forecast_holdout, Oct-Dec 2025 correction replay and 2026 adjustment.
Run after t2_backtest.py. Repeatable: python3 scripts/t2_forecast.py. Uses only data <= 2025-12-31 (prior data) for each correction."""
import sys, json; sys.path.insert(0, "scripts")
from t2_common import *
H = pd.read_pickle(".cache/bt_H.pkl"); cls = pd.read_pickle(".cache/cls.pkl"); S = json.load(open(".cache/bt_summary.json"))
m = tbl("materials"); uom = dict(zip(m.material_id, m.uom)); cost = dict(zip(m.material_id, m.unit_cost_inr))
win = S["winner_by_type"]
H["chosen_method"] = H.demand_type.map(win)
H["chosen"] = [r[r_m] for r_m, r in zip(H.chosen_method, H[["model", "naive", "seasonal_naive", "mean_rate", "croston_sba"]].to_dict("records"))]
# recalibrated band offsets from residuals of the CHOSEN method, per demand type (full 2025 holdout)
H["cres"] = H.actual - H.chosen
QLO, QHI = S["interval"]["quantile_levels_after"]   # widened pair chosen in t2_backtest.py so in-sample AND out-of-sample coverage sit in 75-85%
off = H.groupby("demand_type").cres.quantile([QLO, QHI]).unstack().rename(columns={QLO: "p10", QHI: "p90"})
H["p10"] = (H.chosen + H.demand_type.map(off.p10)).clip(lower=0); H["p90"] = (H.chosen + H.demand_type.map(off.p90)).clip(lower=0)
H["cover_native"] = H.within_interval
cov = {"native": {t: float(g.within_interval.mean()) for t, g in H.groupby("demand_type")} | {"all": float(H.within_interval.mean())},
       "recalibrated_insample": {t: float(((g.actual >= g.p10) & (g.actual <= g.p90)).mean()) for t, g in H.groupby("demand_type")} | {"all": float(((H.actual >= H.p10) & (H.actual <= H.p90)).mean())}}
# ---- Oct-Dec 2025 correction replay (prior data only): month m deviates >20% -> scale month m+1 by actual_m/orig_m
mo = H.groupby(["series_id", "month"])[["actual", "chosen"]].sum().reset_index()
CAP = (0.5, 2.0)
def corr_rule(o0, a0):
    """Correction rule (documented in docs/T2_FORECAST.md). deviation = (orig-actual)/actual, triggers when |dev| > 20% and actual > 0.
    original > 0: SCALE the next month by clip(actual/orig, 0.5, 2.0).
    original <= 0 (after the zero floor, a forecast of nothing; a multiplicative factor of 0 is still 0): ADDITIVE shortfall, the next month gets
    + (actual - 0) spread over its days, i.e. the full observed shortfall is carried forward once. Returns (triggered, method, factor, additive, dev)."""
    if not a0 or a0 <= 0: return False, "none", 1.0, 0.0, None
    dev = (o0 - a0) / a0
    if abs(dev) <= 0.20: return False, "none", 1.0, 0.0, dev
    if o0 > 0: return True, "scale", float(np.clip(a0 / o0, *CAP)), 0.0, dev
    return True, "additive_shortfall", None, float(a0 - max(o0, 0.0)), dev
rows = []
for s, g in mo.groupby("series_id"):
    g = g.set_index("month")
    for mth, nxt in (("2025-09", "2025-10"), ("2025-10", "2025-11"), ("2025-11", "2025-12")):
        a0, o0 = g.loc[mth, "actual"], g.loc[mth, "chosen"]
        trig, cm, f, addq, dev = corr_rule(o0, a0)
        o1, a1 = g.loc[nxt, "chosen"], g.loc[nxt, "actual"]
        adj = o1 * f if cm == "scale" else o1 + addq
        dev1 = (o1 - a1) / a1 if a1 else None
        rows.append(dict(material_id=s.split("|")[0], plant_id=PLANT, uom=uom[s.split("|")[0]], month=nxt, basis_month=mth, basis_deviation=dev, corrected=trig, correction_method=cm, factor=f, additive_qty=addq,
                         original=o1, actual=a1, deviation=dev1, adjusted=adj, abs_error_original=abs(o1 - a1), abs_error_adjusted=abs(adj - a1), gain_qty=abs(o1 - a1) - abs(adj - a1),
                         gain_inr=(abs(o1 - a1) - abs(adj - a1)) * cost[s.split("|")[0]], demand_type=cls.loc[s, "demand_type"]))
R = pd.DataFrame(rows)
rs = {}
for mth, g in R.groupby("month"):
    rs[mth] = dict(series=len(g), corrected=int(g.corrected.sum()), wape_original=wape(g.actual.values, g.original.values), wape_adjusted=wape(g.actual.values, g.adjusted.values),
                   bias_original=float((g.original.sum() - g.actual.sum()) / g.actual.sum()), bias_adjusted=float((g.adjusted.sum() - g.actual.sum()) / g.actual.sum()),
                   gain_inr=float(g.gain_inr.sum()))
g = R
rs["Oct-Dec"] = dict(series=int(g.material_id.nunique()), corrected=int(g.corrected.sum()), wape_original=wape(g.actual.values, g.original.values), wape_adjusted=wape(g.actual.values, g.adjusted.values),
                     bias_original=float((g.original.sum() - g.actual.sum()) / g.actual.sum()), bias_adjusted=float((g.adjusted.sum() - g.actual.sum()) / g.actual.sum()), gain_inr=float(g.gain_inr.sum()))
cs = g[g.corrected]; rs["corrected_only"] = dict(rows=len(cs), wape_original=wape(cs.actual.values, cs.original.values), wape_adjusted=wape(cs.actual.values, cs.adjusted.values), gain_inr=float(cs.gain_inr.sum()))
# ---- 2026 future series: chosen method per type
F = fcst(); F["material_id"] = F.series_id.str.split("|").str[0]
F = F.rename(columns={"net_consumption_forecast": "model"})
F["model"] = F["model"].clip(lower=0)  # a consumption forecast cannot be negative (the log1p back-transform can dip below 0)
hist = train().pivot(index="ds", columns="series_id", values="net_consumption")
y25 = hist[hist.index.year == 2025]
def sn(s, ds):  # seasonal naive: same day last year (2025 actual by day-of-year)
    v = y25[s].values; return v[(ds.dt.dayofyear.values - 1) % 365]
F["demand_type"] = F.series_id.map(cls.demand_type); F["method"] = F.demand_type.map(win)
F["orig"] = F.model
for t, meth in win.items():
    if meth == "model": continue
    for s in F[F.demand_type == t].series_id.unique():
        mk = F.series_id == s; ds = F.loc[mk, "ds"]
        if meth == "seasonal_naive": F.loc[mk, "orig"] = sn(s, ds)
        elif meth == "mean_rate": F.loc[mk, "orig"] = y25[s].mean()
        elif meth == "naive": F.loc[mk, "orig"] = hist[s].iloc[-1]
F["p10"] = (F.orig + F.demand_type.map(off.p10)).clip(lower=0); F["p90"] = (F.orig + F.demand_type.map(off.p90)).clip(lower=0)
F["month"] = F.ds.dt.to_period("M").astype(str)
# Dec-2025 deviation -> Jan-2026 correction (only month with an actual behind it; no 2026 actuals exist at the 2025-12-31 as-of date)
dec = R[R.month == "2025-12"].set_index("material_id"); fac = {}
corr = []
for mid, r in dec.iterrows():
    trig, cm, f, addq, dev = corr_rule(r.original, r.actual)
    fac[mid] = (cm, f, addq)
jan = F.month == "2026-01"; ndays = int(jan.sum() / F.series_id.nunique())
F["method_corr"] = np.where(jan, F.material_id.map(lambda k: fac.get(k, ("none", 1.0, 0.0))[0]), "none")
F["factor"] = np.where(jan, F.material_id.map(lambda k: (fac.get(k, ("none", 1.0, 0.0))[1] or 1.0)), 1.0)
F["add_day"] = np.where(jan, F.material_id.map(lambda k: fac.get(k, ("none", 1.0, 0.0))[2]) / ndays, 0.0)
F["adjusted"] = F.orig * F.factor + F.add_day
F["p10a"] = F.p10 * F.factor + F.add_day; F["p90a"] = F.p90 * F.factor + F.add_day
F.to_pickle(".cache/F.pkl"); R.to_pickle(".cache/R.pkl")
json.dump(dict(cover=cov, replay=rs, offsets=off.to_dict("index"), winners=win, cap=list(CAP)), open(".cache/fc_summary.json", "w"), indent=1, default=float)
H.to_pickle(".cache/bt_H2.pkl")
print(json.dumps(cov)); print(json.dumps(rs, default=float)[:1500])
print(F.groupby("demand_type")[["model", "orig", "adjusted"]].sum().round(0)); print("corrections 2026:", sum(v[0] != "none" for v in fac.values()), "of", len(fac))
print("fc dates", F.ds.min(), F.ds.max(), F.groupby("series_id").size().unique(), F.series_id.nunique())
