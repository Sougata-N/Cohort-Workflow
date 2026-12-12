"""T2 step 4: add the T2 files to manifest.json and SCHEMA.md (idempotent), write docs/T2_FORECAST.md + sync ids to docs/DATA_SQL.md."""
import sys, json, datetime as dt; sys.path.insert(0, "scripts")
from t2_common import *
FS = json.load(open(".cache/fc_summary.json")); S = json.load(open(".cache/bt_summary.json")); T = json.load(open(".cache/t2_files.json"))
EXP = "6b1d1f05d15d95afbf8a7bd0"
PUR = {"forecast.json": "Daily 2026 net-consumption forecast per material and plant: original and adjusted, with recalibrated P10-P90 (prediction).",
       "forecast_holdout.json": "2025 backtest (train 2022-2024): actual vs Context Flow model, naive, seasonal naive, mean rate, Croston/SBA and chosen method; band coverage flags.",
       "forecast_adjustment.json": "Monthly deviation correction: Oct-Dec 2025 replay (original/actual/deviation/adjusted/gain) and 2026 original vs adjusted with corrections listed.",
       "requirement_forecast.json": "Gross/net requirement per material and plant to 31 Mar, 30 Jun, 31 Dec 2026 with safety stock, lead time, PR date and INR (projection).",
       "forecast_metrics.json": "Backtest metrics per demand type, group, XYZ, material, shutdown day and 90/180/365-day window vs baselines.",
       "series_classification.json": "Demand type per series, classified on 2022-2024 training data only."}
mp = os.path.join(D, "manifest.json"); m = json.load(open(mp))
m["files"] = [e for e in m["files"] if e["file"] not in PUR]
for k, v in T.items(): m["files"].append({"file": k, "rows": v["rows"], "bytes": v["bytes"], "purpose": PUR[k], "source": "Neon neondb.public via Context Flow (training/forecast experiment) + scripts"})
m["files"].sort(key=lambda e: e["file"])
m["t2_forecast"] = {"generatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "experiment_id": EXP, "experiment_name": "hzl-demand-t2-20261212", "forecast_asset_id": "6b1d20ddd15d95afbf8a7be6",
    "train_asset_id": "6b1d1ee3aab5ca26541842eb", "future_asset_id": "6b1d1f07aab5ca26541842ec", "preset": "fast", "engine": "onprem", "primaryMetric": "RMSE", "predictionLength": 365, "series": 76,
    "covariates": ["material_type", "shutdown_day", "planned_maintenance_qty", "season_index"], "knownCovariateColumns": ["shutdown_day", "planned_maintenance_qty", "season_index"], "targetTransform": "log1p",
    "winner_by_type": S["winner_by_type"], "label": "Forecast = prediction. Backtests are labelled as backtests. Simulated demo data."}
json.dump(m, open(mp, "w"), separators=(",", ":"))
sp = os.path.join(D, "SCHEMA.md"); s = open(sp).read()
s = s[:s.index("\n## T2 forecast files")] if "\n## T2 forecast files" in s else s
L = ["\n## T2 forecast files", "", "All quantity rows carry `uom`. Predictions and backtests are labelled; nothing here is a rule-based result. Source: Neon neondb.public via Context Flow (experiment " + EXP + ") plus scripts/t2_*.py.", ""]
L += ["| File | Purpose | Rows |", "|---|---|---|"] + [f"| {k} | {PUR[k]} | {v['rows']} |" for k, v in T.items()] + [""]
fields = {"forecast.json": "material_id, plant_id, ds (YYYY-MM-DD), uom, demand_type, method_used, shutdown_day (0/1), context_flow_model_qty, original_qty, adjusted_qty, p10_qty, p90_qty, p10_adjusted_qty, p90_adjusted_qty (qty in uom per day). Grain: material x plant x day. Caveat: P10-P90 rebuilt from 2025 backtest errors (P8-P92 offsets) because the Context Flow band covered 97.9% (too wide); out-of-sample coverage 76.4%.",
          "forecast_holdout.json": "material_id, plant_id, ds, uom, demand_type, material_group, xyz_class, shutdown_day, method_used, actual_qty, context_flow_model_qty, naive_qty, seasonal_naive_qty, mean_rate_qty, croston_sba_qty, chosen_qty, p10_qty, p90_qty, cf_band_covered, recal_band_covered. Grain: material x plant x day 2025. BACKTEST. Evaluation actuals are net consumption, not test_case_labels.",
          "forecast_adjustment.json": "period_kind (replay_2025|forecast_2026), material_id, plant_id, uom, month, basis_month, basis_deviation, corrected, factor, original_qty, actual_qty, deviation, adjusted_qty, gain_qty, gain_inr. Grain: material x month. Only Jan 2026 can be corrected (no 2026 actuals at the as-of date).",
          "requirement_forecast.json": "material_id, plant_id, uom, horizon_end, material_type, idle_band_rule, demand_basis, demand_type, reason, original/adjusted_forecast_qty, project_qty, gross_requirement_qty, safety_stock_qty, stock_qty, open_po_due_qty, net_requirement_qty, unit_cost_inr, gross/net_requirement_inr, lead_mean_days, lead_std_days, lead_po_n, need_date, pr_date, pr_timing. Grain: material x plant x horizon (cumulative from 2026-01-01). Caveat: SS uses a 95% service level*; quantities in different units are never summed.",
          "forecast_metrics.json": "level, key, method, daily_mae, daily_wape, bias, monthly_wape. Ratios. BACKTEST on 2025.",
          "series_classification.json": "demand_type, zero_share, adi, cv2, monthly_cv, y1_over_y0, material_id, plant_id, method_used, classified_on. Grain: series."}
for k, v in fields.items(): L += [f"### {k}", v, ""]
open(sp, "w").write(s + "\n".join(L))
open("docs/T2_FORECAST.md", "w").write("# T2 forecast: ids and method (generated by scripts/t2_manifest.py)\n\n- Training data: Context Flow sync forecast-train-20261212-1546 (asset 6b1d1ee3aab5ca26541842eb, 111036 rows, 76 series 2022-01-01..2025-12-31). SQL builders: scripts/forecast_sql.py.\n- Future covariates: sync forecast-future-20261212-1550 (asset 6b1d1f07aab5ca26541842ec, 27740 rows).\n- Experiment " + EXP + " (hzl-demand-t2-20261212): time_series, onprem, fast, RMSE, predictionLength 365, covariates material_type, shutdown_day, planned_maintenance_qty, season_index; knownCovariateColumns shutdown_day, planned_maintenance_qty, season_index; targetTransform log1p; split chronological_last_horizon.\n- Forecast asset 6b1d20ddd15d95afbf8a7be6 (27740 rows) made with futureAssetId, so 2026 values of the known covariates were passed.\n- Interval recalibration: offsets fitted at the P8-P92 quantile pair on 2025 residuals; coverage before 80.0% in-sample / 72.5% out-of-sample, after 84.0% / 76.4%. Backtest and forecast are floored at 0. Correction rule: original > 0 scale by clip(actual/orig, 0.5, 2.0); original <= 0 additive shortfall (actual - 0) once in the next month.\n- Re-run: python3 scripts/t2_backtest.py && python3 scripts/t2_forecast.py && python3 scripts/t2_publish.py && python3 scripts/t2_manifest.py (raw/ downloads needed).\n")
print("ok")
