# HZL AI inventory control - final report

Plant HZL_DEMO_01, material types ZSPR and ZSPN only. Source: Neon neondb.public via Context Flow (only source). **Simulated demo data**: not company performance, not realised savings. As-of date 2025-12-31; data generated 2026-12-12 10:07 UTC. Every figure below was read from a file in `public/data/` on branch `feature/s-4-t4-dashboard` unless it says otherwise. Earlier per-ticket notes (T1, T2, T4 working notes) are kept in `docs/REPORT_WORKING_NOTES.md`.

## 1. Delivery

| Item | Status |
|---|---|
| PRs (all open, stacked, no merge wait) | #1 T1 data `feature/s-1-t1-data`; #2 T2 forecast `feature/s-2-t2-forecast`; #3 T3 insights `feature/s-3-t3-insights`; #4 T4 dashboard `feature/s-4-t4-dashboard` (base = T3 branch). https://github.com/Sougata-N/Cohort-Workflow/pull/N |
| Preview port | **41002**, production build (`vite preview`). HTTP 200 and its `data/kpis.json` is byte-identical to `public/data/kpis.json` (checked 12 Dec 2026). |
| GitHub Pages URL | https://sougata-n.github.io/Cohort-Workflow/ - **loads**: the root returns the app shell titled "HZL AI inventory control" and `data/manifest.json` returns schema v5, plant HZL_DEMO_01 (fetched this session). Screens, filters and exports were **not** re-checked on the live site (see section 8). |
| Deploy branch | `feature/s-4-t4-dashboard`, folder `/docs` (Pages source: deploy from a branch) |
| Deploy status | "pages build and deployment" runs 48975303534 (`82fb445`), 48975404935 (`9c2c174`), 48975448559 (`65fd82e`): all **success**, last finished 2026-12-12 12:41:53 UTC. The Actions-workflow route (`.github/workflows/pages.yml`) is **not installed**: the connected token has no `workflow` scope. Redeploy = `scripts/publish_pages.sh`, commit `docs/`, push. |
| Auth | None built, as briefed. Anyone with the URL sees everything. Pages on a public repo is public: data is simulated. |
| Plan | `docs/DASHBOARD_PLAN.md` (status per item), `docs/OPERATIONS.md` |

**Board and QA state (not clean).** S-1 and S-2 are in review; S-3 and S-4 are in progress. No QA verdict has been recorded by a non-builder seat. T3 QA failed with 6 recorded rule failures (PR #3). The 12-item design review was **not** independently scored. Last recorded unit run (builder seat): vitest 47 passed, 0 failed; not re-run this session.

**Stack drift to know about.** PR #4 was cut from T3 commit `430b6d9`. Since then T2 QA fixes (`d355b64`) and T3 `insights.json` (`976417c`) landed on the T3 branch. The deployed dashboard therefore shows the **pre-fix T2 data** and has no `insights.json`. Where the later files differ it is stated below.

## 2. Forecast experiment and baselines (T2)

- Context Flow experiment `6b1d1f05d15d95afbf8a7bd0`: time_series, fast, RMSE, onprem, predictionLength 365, 76 moving series (mat|plant), train 2022-2024 for the backtest, 2022-2025 for 2026. Best model ETS.
- RMSE leaderboard (from `docs/REPORT_WORKING_NOTES.md`, T2 run record; **not** a file under `public/data/`): ETS 295.7, Theta 299.9, SeasonalNaive 308.1, Naive 314.5, WeightedEnsemble 319.7, DirectTabular 365.7, RecursiveTabular diverged.
- Covariates material_type, shutdown_day, planned_maintenance_qty, season_index used; the last three passed with 2026 values. Maintenance is inside the forecast, not added again to requirements.
- Classification on train only: steady 70, variable 2, declining 4, intermittent 0.
- **Fallback:** the model had the lowest daily WAPE for every demand type (`forecast_metrics.json` `winner_by_type`), so no baseline replaced it. The Croston / mean-rate rule exists but was never triggered. For XYZ class Z the seasonal naive beats the model (0.655 vs 0.753).

## 3. Backtest 2025 (`forecast_metrics.json`, labelled BACKTEST)

| Scope | Model | Naive | Seasonal naive | Mean rate | Croston/SBA |
|---|---|---|---|---|---|
| All, daily WAPE | 0.229 | 0.320 | 0.261 | 0.411 | 0.358 |
| All, daily MAE | 75.08 | 104.79 | 85.62 | 134.58 | 117.12 |
| Steady (70) | 0.231 | 0.320 | 0.263 | 0.415 | 0.360 |
| Variable (2) | 0.149 | 0.323 | 0.195 | 0.201 | 0.192 |
| Declining (4) | 0.102 | 0.249 | 0.154 | 0.187 | 0.215 |
| First 90 / 180 / 365 days (all) | 0.194 / 0.206 / 0.229 | 0.367 / 0.314 / 0.320 | 0.278 / 0.254 / 0.261 | - | - |
| Shutdown days (23) | 0.484 | 5.457 | 1.356 | 5.611 | 5.239 |

- Model daily bias -14.0% (biased low); steady -14.3%. Seasonal naive has the better **monthly** WAPE (0.031 vs 0.140) on all series.
- By XYZ (model daily WAPE): X 0.138, Y 0.224, Z 0.753.
- **P10-P90 coverage** (target 75-85%): native band 97.9%; recalibrated 80.0% in sample, **72.5% out of sample** (H2 from H1) - below range, not validated. The T2 branch after QA fixes (`d355b64`, not in the deployed dashboard) publishes P8-P92 offsets: 84.0% in sample, 76.4% out of sample.

## 4. Oct-Dec 2025 correction (`forecast_adjustment.json`, replay on prior data only)

- Rule: a month deviating >20% corrects the next month, factor capped 0.5-2.0*. 228 series-months; **40 corrected** (13 in Oct, 13 in Nov, 14 in Dec). The T2 branch file has 41.
- WAPE original 0.237 to adjusted 0.181; gain INR 694.7M on corrected rows. 
- 2026: both original and adjusted are published; 15 series corrected (Jan 2026 from Dec 2025). No 2026 actuals exist, so later months are uncorrected. 2026 total forecast 7,803,484 original / 7,808,928 adjusted (units mixed EA/L/SET; shown only as a reconciliation, never as a planning figure).

## 5. Requirement and inventory totals

Requirement (`requirement_forecast.json`, 97 materials per horizon, cumulative from 2026-01-01, INR; reproduced by summing the file):

| Horizon | Gross | Net (gross + SS - stock - open PO due, min 0) |
|---|---|---|
| 31 Mar 2026 | 11,036.95 M (1,103.69 Cr) | 3,319.74 M (331.97 Cr) |
| 30 Jun 2026 | 23,251.43 M (2,325.14 Cr) | 12,838.77 M (1,283.88 Cr) |
| 31 Dec 2026 | 48,337.15 M (4,833.71 Cr) | 34,952.74 M (3,495.27 Cr) |

Inventory at 2025-12-31 (`manifest.json` checks, `kpis.json`): 92 stocked materials (5 no-stock codes marked, excluded); gross value INR 17,602,718,966.29 (1,760.27 Cr), equal to qty x cost and to every summary cut (diff 0). Idle bands by rule: Active 71, SM 5, NM 4, Obsolete 12 (obsolete value INR 2,807.74 M). Overstock 6 materials, excess INR 2.69bn (268.74 Cr). 11 understock or critical. Open POs 59 lines, INR 7.07bn. Lead time mean 39.04 days over 770 pairs.

## 6. KPIs, variable pay, POC, label scores, reorder quantity

**No published KPI-scoring, variable-pay, POC or label-score file exists in `public/data/`** (T3 published `insights.json` with items 1-13 and 15 on its own branch; items 14, 16, 17 are listed under `deferred`). The KPI figures below are computed in the browser by `src/data/kpis.ts` / `kpiTable.ts` from `kpis.json`, `purchase_requisitions.json` and `forecast_metrics.json`. They are traceable to those files but are **not** a published Data-seat output, so each row says what supports it.

| KPI | Dashboard value (Oct-Dec 2025) | Target | Status | Support |
|---|---|---|---|---|
| 1 Gross inventory -10% | INR 1,760.27 Cr (baseline 1,438.88 Cr, Jan 2025 = lowest FY2024-25 month-end) | 1,294.99 Cr | Off target | `kpis.json` - Met as computed |
| 2 NMI -10% | INR 71.69 Cr (baseline 5.73 Cr, Sep 2024) | 5.15 Cr | Off target | `kpis.json` |
| 3 SMI -20% | INR 91.24 Cr (baseline 1.90 Cr, Aug 2024) | 1.52 Cr | Off target | `kpis.json` |
| 4 Obsolete conversion -5%* | INR 32.16 Cr vs target 64.02 Cr | -5% vs past FY* | Shown as on target | Assumed*; needs HZL to confirm the basis |
| 5 Demand 1-WAPE | 77.1% (1 - 0.229, backtest) | 100% | Off | `forecast_metrics.json` |
| 6 Inventory 1-WAPE >90%* | - | - | **Not met** | No stock-level backtest file |
| 7 SM/NM recall + precision 100%* | - | - | **Not met** | No label scoring; the Idle screen shows precision/recall of two fixed rules, not label scores |
| 8 Vital + insurance >= SS >95%* | 81.8% | 95% | Off | Computed from `materials.json` |
| 9 ROP reviewed 100%* | 100% | 100% | On | `rop_history.json` |
| 10 Duplicates found 100% | - | - | **Not met** | Duplicates listed (Data quality) but not scored against labels |
| 11 PR date coverage 100%* | 71.1% | 100% | Off | `purchase_requisitions.json` |
| 12 PRs -10% vs same half | 266 (FY2025-26 H1) vs 274 (FY2024-25 H1); cancelled excluded | 246 | Off | `purchase_requisitions.json` |
| 13 NOM days cut >= 1 | DOH average Oct-Dec 116.6 vs prior-FY average 107.6: **rose 9.0 days** | cut >= 1 | Off | `kpis.json` DAYS_ON_HAND |

KPI 4, 8, 9 and 11 values are as computed by the KPIs screen (`kpiTable.ts`) and were not re-derived from the files this session; KPIs 1-3, 5, 12 and 13 were re-derived from the files this session. Overall: KPIs 1-3, 5, 9, 12, 13 are supported by a published file; 4, 8, 11 are computed with assumptions*; **6, 7, 10 are Not met**. KPI 14 history by month and quarter is on the KPIs screen; KPI 1-4 splits by warehouse, type, group and criticality are rebuilt from `stock_monthly.json` (unit-tested to equal the published series).

**Variable pay (item 16): Simulated, illustrative.** Slabs and SMI bands are coded as briefed. For Oct-Dec 2025 NOM days rose (-9.0) and SMI rose, so the statement is **Not eligible, INR 0**. No pay file is published and nothing is a claim of money earned.

**POC (item 17): Not met.** The Oct-Dec 2025 predicted-vs-actual comparison against the 90% bar and the reduction vs 10% have no published file. HZL inputs needed: the target definitions per item, and the scoring output for items 3, 4, 10 from the labels.

**Label scores: Not met.** `scoring/test_case_labels.json` (71 simulated rows, scoring only, outside the served folder) has not been scored: no found / missed / false-alarm counts exist. The only found/missed/false-alarm figures are the item 4 backtest of two fixed rules (origins to 31 Dec 2025; worst-case bound recall 100%, precision 3.0% / 4.5% / 7.1% at 3 / 6 / 12 months; low-issue-rate rule precision 100%, recall 23.8% / 14.3% / 7.0%). They are backtests, not label scores.

**Reorder quantity (item 5): Simulated rule, not file-backed.** `reorder.json` holds 63 source recommendations (INR 9.18bn, documented "T3 recomputes under the briefed rules"). The Reorder screen applies the briefed rule in `src/data/reorderRules.ts` (order up to max, at least MOQ, rounded to the multiple; Raise now with days overdue) and is unit-tested, but no published file contains those quantities. The PR workflow (Suggested, Under review, Approved/Rejected) is **Simulated - not connected**, kept in browser local storage. Savings (item 11): FY2025-26 353 PRs, 335 needed under the rule, reduction INR 226.2 Cr, holding at 8%* INR 18.1 Cr - a dashboard computation, not realised savings.

## 7. Reconciliation (`manifest.json` checks)

- Stock value 17,602,718,966.29 = recomputed = KPI gross inventory = sum of idle band, status, material type, group, criticality and storage-location cuts (diff 0).
- Consumption: 119,409 raw rows to 134,412 dense rows (92 x 1,461 days); net 38,178,070 both raw and published; net = 261 - 262 max diff 0.
- Plan vs actual: 687 rows, 0 variance mismatches (Variance = Plan - PO, + means under plan). PO 1,938, GR 1,986, 0 orphan GRs, 59 open PO lines.
- Plant filter: 0 rows for other plants; forbidden-content hits none; credentials not published.
- **Mismatches reported (rules win):** 5 no-stock codes carry class flags; HZL1800001 VITAL below safety stock (source UNDERSTOCK, rule CRITICAL_SHORTAGE*); 7 materials where PO-less-GR open qty differs from snapshot on-order by 1 unit; ZSPR PR lines of type "Partly" (77) have no shutdown link.
- Refresh: 06:00 IST daily* is **not scheduled** (no scheduler connected). Last refresh 2026-12-12 15:37 IST; next is a manual `scripts/refresh.sh`.

## 8. Limits and open items

- **Live site not fully verified.** The Pages root and data files load (fetched). A browser sweep of screens, filters and CSV exports ran against a local copy under the same `/Cohort-Workflow/` path: 21 routes, no page errors; Warehouse filter cut gross inventory from INR 1,760.27 Cr (92 materials) to INR 37.39 Cr (17); 5 CSVs downloaded; `/notifications` has no CSV button. The sandbox cannot reach github.io, so the same checks were **not** repeated on the live URL.
- Pages is served from a committed build in `docs/`; it must be rebuilt for each code change.
- T2 QA defects F1-F3 were fixed on the T2 branch (`d355b64`) but are not in this branch's data (out-of-sample band 72.5% here vs 76.4% there; 40 vs 41 corrected rows). Rebasing T4 onto the T3 branch and republishing is the next step.
- T3 QA: FAIL, not recorded on the board; T4 independent design review not done.
- Push, mail, push-notification and HZL environment are **Simulated - not connected**; nothing is sent.
- Items marked * are assumed, HZL to confirm.
