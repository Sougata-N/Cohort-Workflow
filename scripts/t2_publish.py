"""T2 step 3: requirement forecast + publish forecast, forecast_holdout, forecast_adjustment, requirement_forecast, forecast_metrics, series_classification.
Run: python3 scripts/t2_publish.py  (after t2_backtest.py and t2_forecast.py). Requirement horizons are cumulative from 2026-01-01."""
import sys, json, datetime as dt; sys.path.insert(0, "scripts")
from t2_common import *
from common import table_file, write_json
Z = 1.65  # 95% service level*
F = pd.read_pickle(".cache/F.pkl"); H = pd.read_pickle(".cache/bt_H2.pkl"); R = pd.read_pickle(".cache/R.pkl"); cls = pd.read_pickle(".cache/cls.pkl")
S = json.load(open(".cache/bt_summary.json")); FS = json.load(open(".cache/fc_summary.json"))
m = tbl("materials"); pj = tbl("projects"); op = tbl("open_pos"); lp = tbl("lead_times_po"); d = train()
mm = m.set_index("material_id"); mov = set(F.material_id)
files = {}
r4 = lambda df, cols: df.assign(**{c: pd.to_numeric(df[c], errors="coerce").round(4) for c in cols})
# ---------- forecast (daily, 2026)
fo = F.assign(plant_id=PLANT, uom=F.material_id.map(mm.uom), shutdown_day=0)
sdc = tbl("shutdown_calendar").set_index("date").shutdown_day
fo["shutdown_day"] = fo.ds.dt.strftime("%Y-%m-%d").map(sdc).fillna(0).astype(int)
fo["ds"] = fo.ds.dt.strftime("%Y-%m-%d")
fo = fo.rename(columns={"model": "context_flow_model_qty", "orig": "original_qty", "adjusted": "adjusted_qty", "p10": "p10_qty", "p90": "p90_qty", "method": "method_used"})
fo["p10_adjusted_qty"] = fo.p10a; fo["p90_adjusted_qty"] = fo.p90a
cols = ["material_id", "plant_id", "ds", "uom", "demand_type", "method_used", "shutdown_day", "context_flow_model_qty", "original_qty", "adjusted_qty", "p10_qty", "p90_qty", "p10_adjusted_qty", "p90_adjusted_qty"]
fo = r4(fo, ["context_flow_model_qty", "original_qty", "adjusted_qty", "p10_qty", "p90_qty", "p10_adjusted_qty", "p90_adjusted_qty"])
files["forecast.json"] = table_file("forecast.json", fo[cols], {"grain": "material x plant x day, 2026-01-01..2026-12-31, moving items only (76)", "note": "Forecast of daily net consumption (261 minus 262). original_qty = chosen method per demand type; adjusted_qty = after the monthly deviation correction; adjusted feeds requirement, inventory forecast and PRs. Band p10/p90 recalibrated from 2025 backtest errors. Predictions, not rule-based results."}, cols)
# ---------- holdout (2025 backtest)
ho = H.copy(); ho["plant_id"] = PLANT; ho["material_id"] = ho.series_id.str.split("|").str[0]; ho["uom"] = ho.material_id.map(mm.uom); ho["ds"] = ho.ds.dt.strftime("%Y-%m-%d")
ho = ho.rename(columns={"actual": "actual_qty", "model": "context_flow_model_qty", "naive": "naive_qty", "seasonal_naive": "seasonal_naive_qty", "mean_rate": "mean_rate_qty", "croston_sba": "croston_sba_qty", "chosen": "chosen_qty", "chosen_method": "method_used"})
ho["cf_band_covered"] = ho.within_interval.astype(int); ho["recal_band_covered"] = ((ho.actual_qty >= ho.p10) & (ho.actual_qty <= ho.p90)).astype(int)
ho = ho.rename(columns={"p10": "p10_qty", "p90": "p90_qty"})
hc = ["material_id", "plant_id", "ds", "uom", "demand_type", "material_group", "xyz_class", "shutdown_day", "method_used", "actual_qty", "context_flow_model_qty", "naive_qty", "seasonal_naive_qty", "mean_rate_qty", "croston_sba_qty", "chosen_qty", "p10_qty", "p90_qty", "cf_band_covered", "recal_band_covered"]
ho = r4(ho, [c for c in hc if c.endswith("_qty")])
files["forecast_holdout.json"] = table_file("forecast_holdout.json", ho[hc], {"grain": "material x plant x day, 2025-01-01..2025-12-31 (BACKTEST: model trained on 2022-2024 only; baselines computed by script on the same holdout)", "note": "Backtest, not live forecast. Context Flow forecast-evaluation download joined with script baselines."}, hc)
# ---------- forecast_adjustment: Oct-Dec 2025 replay + 2026 monthly corrections
a1 = R.assign(period_kind="replay_2025", basis_month=R.basis_month).copy()
F["add_day"] = F["add_day"].astype(float)
fm = F.groupby(["material_id", "month"]).agg(original=("orig", "sum"), adjusted=("adjusted", "sum"), factor=("factor", "max"), correction_method=("method_corr", "first"), additive_qty=("add_day", "sum")).reset_index()
fm["plant_id"] = PLANT; fm["uom"] = fm.material_id.map(mm.uom)
fm["corrected"] = fm.correction_method != "none"; fm["period_kind"] = "forecast_2026"; fm["basis_month"] = np.where(fm.month == "2026-01", "2025-12", None)
fm["gain_qty"] = None; fm["actual"] = None; fm["deviation"] = None
a = pd.concat([a1, fm], ignore_index=True)
a["basis_deviation"] = a.basis_deviation.where(a.basis_month.notna())
acols = ["period_kind", "material_id", "plant_id", "uom", "month", "basis_month", "basis_deviation", "corrected", "correction_method", "factor", "additive_qty", "original", "actual", "deviation", "adjusted", "gain_qty", "gain_inr"]
a = a[acols].rename(columns={"original": "original_qty", "actual": "actual_qty", "adjusted": "adjusted_qty"})
acols = [c if c not in ("original", "actual", "adjusted") else c for c in a.columns]
a = r4(a, ["basis_deviation", "factor", "additive_qty", "original_qty", "actual_qty", "deviation", "adjusted_qty", "gain_qty", "gain_inr"])
files["forecast_adjustment.json"] = table_file("forecast_adjustment.json", a, {"rule": "If a month's forecast deviates from actual by more than 20% (actual > 0), the next month is corrected. Original > 0: scaled by actual/original (capped 0.5-2.0*), correction_method=scale. Original <= 0 (zero-floored forecast of nothing; a factor of 0 is still 0): the observed shortfall (actual - 0) is added once to the next month, correction_method=additive_shortfall, additive_qty, factor null. Uses only data up to the basis month. deviation = (original - actual)/actual; gain = |orig-actual| - |adjusted-actual|. replay_2025 = Oct-Dec 2025 replay on the holdout; forecast_2026 = original and adjusted monthly, corrected=true lists the corrections. Only Jan 2026 can be corrected: the as-of date is 2025-12-31, so no 2026 actuals exist yet."})
# ---------- requirement forecast
cum = F.assign(ds=F.ds).set_index("ds")
sd25 = d[d.ds.dt.year == 2025].pivot(index="ds", columns="series_id", values="net_consumption")
lt = lp.groupby("material_id").lead_days.agg(["count", "mean", "std"]).rename(columns={"count": "lead_po_n", "mean": "lead_mean_days", "std": "lead_std_days"})
opn = op[(op.status != "RECEIVED") & (op.open_qty > 0)].copy(); opn["due"] = pd.to_datetime(opn.promised_delivery_date)
pj["due"] = pd.to_datetime(pj.required_date)
HOR = [("2026-03-31", "31 Mar 2026"), ("2026-06-30", "30 Jun 2026"), ("2026-12-31", "31 Dec 2026")]
ASOF = pd.Timestamp("2025-12-31"); recs = []
for mid in m.material_id:
    r = mm.loc[mid]; moving = mid in mov
    stock = float(r.available_qty or 0); cost = float(r.unit_cost_inr or 0)
    L = lt.loc[mid] if mid in lt.index else None
    lmean = float(L.lead_mean_days) if L is not None else (float(r.planned_delivery_days) if pd.notna(r.planned_delivery_days) else 0.0)
    lstd = float(L.lead_std_days) if (L is not None and pd.notna(L.lead_std_days)) else 0.0
    if moving:
        s = mid + "|" + PLANT; dm = float(sd25[s].mean()); dsd = float(sd25[s].std())
        ss = Z * np.sqrt(lmean * dsd ** 2 + (dm ** 2) * lstd ** 2)
        fd = F[F.material_id == mid].set_index("ds")
        basis = "forecast"; reason = "moving item: adjusted forecast"
    else:
        dm = dsd = 0.0; ss = 0.0; fd = None; basis = "zero_non_moving"
        reason = {"OBSOLETE": "obsolete (>365 days since last issue): demand 0, only planned requirements", "NM": "non-moving (181-365 days): demand 0, only planned requirements", "NO_MOVEMENT": "no stock and no movement: demand 0, only planned requirements"}.get(r.idle_band_rule, "not moving: demand 0")
        # planned requirements: project + maintenance + shutdown for non-moving items (none exist in 2026 for these codes)
    po_all = opn[opn.material_id == mid]; pr_all = pj[pj.material_id == mid]
    # projected-stock path -> need date and PR date
    need = None
    if moving:
        days = pd.date_range("2026-01-01", "2026-12-31"); dem = fd.adjusted.reindex(days).values.copy()
        for _, p in pr_all.iterrows(): dem[(days == p.due).argmax()] += p.required_qty
        rec = np.zeros(len(days))
        for _, p in po_all.iterrows():
            i = 0 if p.due < days[0] else (days == p.due).argmax() if p.due <= days[-1] else None
            if i is not None: rec[i] += p.open_qty
        path = stock + np.cumsum(rec - dem); hit = np.flatnonzero(path < ss)
        need = days[hit[0]] if len(hit) else None
    for hz, lab in HOR:
        H_ = pd.Timestamp(hz)
        fq = float(fd.adjusted[fd.index <= H_].sum()) if moving else 0.0
        fo_ = float(fd.orig[fd.index <= H_].sum()) if moving else 0.0
        pq = float(pr_all[pr_all.due <= H_].required_qty.sum())
        gross = fq + pq
        poq = float(po_all[po_all.due <= H_].open_qty.sum())
        net = max(0.0, gross + ss - stock - poq)
        pr_date = None; pr_note = None
        if need is not None and need <= H_:
            pr_date = (need - pd.Timedelta(days=int(round(lmean + lstd)))).strftime("%Y-%m-%d")
            pr_note = "Raise now (overdue)" if pd.Timestamp(pr_date) <= ASOF else "scheduled"
        recs.append(dict(material_id=mid, plant_id=PLANT, uom=r.uom, horizon_end=hz, horizon_label=lab, material_type=r.material_type, idle_band_rule=r.idle_band_rule, demand_basis=basis,
                         demand_type=cls.demand_type.get(mid + "|" + PLANT), reason=reason, original_forecast_qty=fo_, adjusted_forecast_qty=fq, project_qty=pq, maintenance_note="in forecast (planned_maintenance_qty covariate); not added again",
                         gross_requirement_qty=gross, safety_stock_qty=ss, stock_qty=stock, open_po_due_qty=poq, net_requirement_qty=net, unit_cost_inr=cost, gross_requirement_inr=gross * cost, net_requirement_inr=net * cost,
                         lead_mean_days=lmean, lead_std_days=lstd, lead_po_n=int(L.lead_po_n) if L is not None else 0, need_date=need.strftime("%Y-%m-%d") if need is not None and need <= H_ else None,
                         pr_date=pr_date, pr_timing=pr_note, t1_safety_stock_qty=r.safety_stock_plant))
Q = pd.DataFrame(recs)
rc = list(Q.columns); Q = r4(Q, [c for c in rc if c.endswith(("_qty", "_inr", "_days"))])
files["requirement_forecast.json"] = table_file("requirement_forecast.json", Q, {"as_of": "2025-12-31", "grain": "material x plant x horizon (cumulative from 2026-01-01 to 31 Mar, 30 Jun, 31 Dec 2026)",
    "formula": "gross = adjusted forecast + project requirements due by the horizon (maintenance is already inside the forecast through the planned_maintenance_qty covariate, never added again); net = max(0, gross + safety stock - stock - open PO due by the horizon); INR = qty x unit cost. SS = 1.65 x sqrt(L x sd_d^2 + d^2 x sd_L^2)* from PO-to-GR lead mean/spread and 2025 daily demand; PR date = date projected stock falls below SS minus (lead mean + lead spread) days.",
    "note": "Obsolete, NM and no-movement items carry demand 0 plus planned requirements (none exist for them in 2026); reason column lists why. Projection, not a rule-based result."})
# ---------- metrics + classification
mr = []
def add(level, key, meth, v):
    mr.append(dict(level=level, key=key, method=meth, daily_mae=v.get("mae"), daily_wape=v.get("wape"), bias=v.get("bias"), monthly_wape=v.get("monthly_wape")))
for c, v in S["all"].items(): add("all", "all", c, v)
for t, v in S["by_type"].items():
    for c in ("model", "naive", "seasonal_naive", "mean_rate", "croston_sba"): add("demand_type", t, c, v[c])
for lvl, k in (("material_group", "by_group"), ("xyz_class", "by_xyz")):
    for t, v in S[k].items():
        for c, x in v.items(): add(lvl, t, c, {"wape": x["daily_wape"], "bias": x["bias"]})
for k, v in S["shutdown"].items():
    for c in ("model", "naive", "seasonal_naive", "mean_rate", "croston_sba"): add("shutdown", k, c, v[c])
for w, v in S["windows"].items():
    for t, x in v.items():
        for c, y in x.items(): add("window_" + w + "d", t, c, {"wape": y})
per = pd.read_pickle(".cache/per.pkl")
for _, r in per.iterrows():
    for c in ("model", "naive", "seasonal_naive", "mean_rate", "croston_sba"): add("material", r.series_id.split("|")[0], c, {"wape": r[c + "_wape"], "mae": r.model_mae if c == "model" else None, "bias": r.model_bias if c == "model" else None})
M = pd.DataFrame(mr); M["uom_note"] = "ratios; qty-weighted within unit mix"
M = r4(M, ["daily_mae", "daily_wape", "bias", "monthly_wape"])
files["forecast_metrics.json"] = table_file("forecast_metrics.json", M, {"note": "BACKTEST on 2025 (train 2022-2024). Per demand type, not one overall RMSE. window_90d/180d/365d = WAPE over the first 90/180/365 days of 2025. Baselines computed by script on the same holdout.", "winner_by_type": S["winner_by_type"], "interval": {"native_p10_p90_coverage": FS["cover"]["native"], "recalibrated_p10_p90_coverage_insample": FS["cover"]["recalibrated_insample"], "recalibrated_p10_p90_coverage_out_of_sample_H2_from_H1": S["interval"]["recalibrated_oos_coverage_H2_from_H1"], "recalibration_before_after": {"before_plain_p10_p90_insample": S["interval"]["before_plain_p10_p90_insample_coverage"], "before_plain_p10_p90_out_of_sample_H2_from_H1": S["interval"]["before_plain_p10_p90_oos_coverage_H2_from_H1"], "after_quantile_levels": S["interval"]["quantile_levels_after"], "after_insample": FS["cover"]["recalibrated_insample"], "after_out_of_sample_H2_from_H1": S["interval"]["recalibrated_oos_coverage_H2_from_H1"]}}})
cl = cls.reset_index(); cl["material_id"] = cl.series_id.str.split("|").str[0]; cl["plant_id"] = PLANT; cl["method_used"] = cl.demand_type.map(S["winner_by_type"]); cl["classified_on"] = "train 2022-01-01..2024-12-31 only"
files["series_classification.json"] = table_file("series_classification.json", cl.drop(columns="series_id"), {"note": "Demand type per series from the training period only (steady / variable / intermittent / declining incl. stopped / no_movement). Spikes kept."})
json.dump({k: {"rows": v["rows"], "bytes": v["bytes"]} for k, v in files.items()}, open(".cache/t2_files.json", "w"))
print({k: (v["rows"], v["bytes"]) for k, v in files.items()})
