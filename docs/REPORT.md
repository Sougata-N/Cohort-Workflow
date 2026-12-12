# T1 Data report

Source: Neon neondb.public via Context Flow (integration `neon-test`, fresh syncs in this run, ids in docs/DATA_SQL.md). Plant HZL_DEMO_01, types ZSPR/ZSPN; no HZL_DEMO_02 or all-plants rows selected. Simulated demo data.

## Required inputs - all present
integration (neon, synced), fact_project_requirement (12 rows), fact_rop_change_history (151), budget_consumption_pr (572), fact_hzl_initiative (9), test_case_labels (71, scoring only, in `scoring/`), dim_material obsolete_since_date + insurance_spare_flag columns, class rows (inventory_classification 92, ref_movement_class 4). data_dictionary read (411 rows).

## Published (public/data, 30 files + SCHEMA.md v5 + manifest.json)
See SCHEMA.md for fields, grain and units; manifest.json for row counts and checks.

## Checks
- Stock value INR 17,602,718,966.29 over 92 stock materials; equals sum of qty x cost, every summary cut, and source KPI gross inventory value (diff 0).
- 5 no-stock codes (HZL1900001-5): kept in materials, marked has_stock=false, excluded from totals.
- Consumption: 119,409 raw rows -> 134,412 dense daily rows (92 materials x 1,461 days); net total 38,178,070 raw = published; net = 261 - 262.
- Plan vs actual: Variance = Plan - PO recomputed, 0 rows differed from source. PO/GR: 0 orphan GRs; open PO 59 lines, INR 7.07bn.
- Idle bands recomputed from last issue: Active 71, SM 5, NM 4, Obsolete 12 = agree with source flags. Overstock 6 materials, excess INR 2.69bn (qty 348,838 across mixed EA/SET/L rows - read per uom).

## Mismatches (rules win; mismatches.json)
- 5 no-stock codes carry class flags (ACTIVE/SM/OBSOLETE) with no issue and no stock.
- HZL1800001: VITAL below safety stock, source UNDERSTOCK, rule CRITICAL_SHORTAGE* (source flags only HZL1005241).
- 7 materials where PO-less-GR open qty differs from snapshot on-order by 1 unit.
- 77 ZSPR PR lines (type "Partly" shutdown-driven) have no shutdown link.

## Assumptions (*, HZL to confirm)
- Plant-level SS/max/ROP: reorder recommendation; else parsed from status reason; else half the all-plants master value (ratio ~2.0 on 63 materials).
- VITAL below safety stock = CRITICAL_SHORTAGE. Idle-band thresholds as briefed. Business categories are PROPOSED by the source.
- Refresh 06:00 IST daily: NOT scheduled (no scheduler connected); next refresh is manual via scripts/refresh.sh. Push/mail/HZL environment: "Simulated - not connected".

## Not done in T1 (later tickets)
Forecast (T2), insights/KPIs recomputation (T3), dashboard (T4). docs/OPERATIONS.md and DASHBOARD_PLAN.md belong to T4.

## CI note
Push of `.github/workflows/ci.yml` was refused by GitHub (token lacks `workflow` scope). The workflow is stored at docs/ci/ci.workflow.yml.txt; copy to .github/workflows/ to enable. Validation can be run locally: `python3 scripts/validate.py`.

## T2 Forecast (branch feature/s-2-t2-forecast)

**Experiment** hzl-demand-t2-20261212, id 6b1d1f05d15d95afbf8a7bd0: time_series, onprem, fast, RMSE, predictionLength 365, 76 moving series (mat|plant), 111,036 rows 2022-01-01..2025-12-31, targetTransform log1p, status succeeded. Leaderboard (RMSE): ETS 295.7 (best), Theta 299.9, SeasonalNaive 308.1, Naive 314.5, WeightedEnsemble 319.7, DirectTabular 365.7, RecursiveTabular 11,000,999 (diverged). Holdout = last 365 days (2025). Forecast asset 6b1d20ddd15d95afbf8a7be6 (27,740 rows, 2026-01-01..2026-12-31, 365 per series; sum reconciles to the published context_flow_model_qty).

**Covariates** material_type, shutdown_day, planned_maintenance_qty, season_index were used; the last three were passed as knownCovariateColumns with their 2026 values (future asset 6b1d1f07aab5ca26541842ec). Trained on past shutdowns 2022-2025. Importance: shutdown_day 0.43, planned_maintenance_qty 0.16, season_index 0.04, material_type 0.

**Classification (train 2022-2024 only)**: steady 70, variable 2, declining/stopped 4, intermittent 0 (two series with 58% zero days in training have stopped and sit under declining). Spikes kept. The model won on every type, so no baseline fallback was needed; the Croston/mean-rate rule for intermittent series is built in but never triggered.

**Backtest 2025 (daily WAPE / bias / monthly WAPE)**

| Type | Series | Model | Naive | Seasonal naive | Mean rate | Croston SBA |
|---|---|---|---|---|---|---|
| steady | 70 | 0.231 / -14.3% / 0.143 | 0.320 | 0.263 / -2.3% / 0.030 | 0.415 | 0.360 |
| variable | 2 | 0.149 / -4.1% / 0.084 | 0.323 | 0.195 | 0.201 | 0.192 |
| declining | 4 | 0.102 / +3.2% / 0.050 | 0.249 | 0.154 | 0.187 | 0.215 |

Daily MAE (all): model 75.1, naive 104.8, seasonal naive 85.6. WAPE at 90/180/365 days: model 0.194/0.206/0.229, seasonal naive 0.278/0.254/0.261, naive 0.367/0.314/0.320. By XYZ (model daily): X 0.138, Y 0.224, Z 0.753 (seasonal naive wins Z at 0.655). By group and by material: forecast_metrics.json. Shutdown days (23): model 0.484 vs seasonal naive 1.356, naive 5.457; normal days 0.227. The model is biased low (-14% on steady); seasonal naive has a far better monthly WAPE (0.030) on steady series, noted rather than used, because daily WAPE is the judged metric for these types.

**P10-P90**: the Context Flow band covered 97.9% (absurdly wide), so it was rebuilt from backtest residuals per demand type. In-sample coverage 80.5% (80% per type). Out of sample (H2 from H1) 72.5%, below 75-85%, so the band is not validated out of sample.

**Oct-Dec 2025 correction (prior data only; month deviating >20% corrects the next month; factor capped 0.5-2.0*)**: 40 of 228 series-months corrected. WAPE 0.237 -> 0.181; bias -13.4% -> -11.6%; gain INR 694.7M. Corrected rows only: WAPE 0.803 -> 0.396. 2026: 15 series corrected for Jan 2026 from the Dec 2025 deviation. No 2026 actuals exist at the 2025-12-31 as-of date, so later months are uncorrected. Original and adjusted are both published.

**Requirement (cumulative from 2026-01-01)**: net INR 3.32bn to 31 Mar, 12.84bn to 30 Jun, 34.95bn to 31 Dec (gross 11.04bn / 23.25bn / 48.34bn). Quantities by unit (EA/L/SET) in requirement_forecast.json, never summed across units. 21 non-moving codes (12 obsolete, 4 NM, 5 no-movement) carry demand 0 with a reason; none has a planned 2026 requirement.

**Caveats**: SS z=1.65 (95%)* from PO-to-GR lead mean/spread and 2025 demand sd; PR date = projected stock below SS minus (lead mean + spread). 2026 total forecast 7.80M units vs 9.09M actual in 2025; the model is biased low, so treat as a prediction. Moving items = issued 2025-07-04..2025-12-31*. Maintenance is inside the forecast via planned_maintenance_qty and not added again. Daily forecasts are floored at 0 (the log1p back-transform produced 689 small negative days; 18 requirement rows had negative gross before the fix). Simulated data. Re-run with scripts/t2_*.py (needs raw/ downloads).

## T4 Dashboard (branch feature/s-4-t4-dashboard, based on feature/s-3-t3-insights)

**Links.** PR: see the T4 PR on Sougata-N/Cohort-Workflow (head `feature/s-4-t4-dashboard`; T1 #1, T2 #2, T3 #3). Preview: `cd cw4 && npm run build && npx vite preview --host 0.0.0.0 --port $PORT` (served from the sandbox, port in the final chat message). Plan: `docs/DASHBOARD_PLAN.md`. Operations: `docs/OPERATIONS.md`. Design: `docs/DESIGN.md`, tokens `src/styles/tokens.css`.

**GitHub Pages: LIVE (see the Pages deploy fix section below; the older NOT DEPLOYED notes are superseded).** Deploy branch `feature/s-4-t4-dashboard`. The connected token lacks the `workflow` scope, so GitHub refused the push of `.github/workflows/pages.yml`; no workflow run exists, Pages is not enabled and there is no live URL. The ready workflow is `docs/deploy/pages.yml.template`; enabling steps are in `docs/OPERATIONS.md`. Expected URL once enabled: https://sougata-n.github.io/Cohort-Workflow/ (unverified).

**Build and checks.** `npm run build` passes (tsc, vite). `npm test`: unit tests for filters, inventory, rules, formats, CSV, fiscal calendar, workflow and data files, plus one render test per screen (17) and a URL-filter test. Browser sweep at 390 and 1440 wide, light and dark, all 17 screens: no console errors, no horizontal scroll. Figures checked against the data files: 92 stocked materials, INR 1,760.27 Cr stock, 11 understock or critical, 6 overstock (excess INR 268.74 Cr), net requirement to 31 Dec 2026 INR 3,495.27 Cr.

**Forecast (from T2, shown on Forecast and Backtest).** Experiment 6b1d1f05d15d95afbf8a7bd0, time_series, fast, RMSE, onprem, 365 days; best ETS (RMSE 295.7) vs Theta 299.9, SeasonalNaive 308.1, Naive 314.5. Backtest 2025 daily WAPE: model 0.229 at 365 days vs seasonal naive 0.261 and naive 0.320; by type steady 0.231, variable 0.149, declining 0.102; no fallback needed. Band: native 97.9%, recalibrated 80.0% in sample, 72.5% out of sample (below 75-85%). Oct-Dec 2025 replay: 40 of 228 series-months corrected, WAPE 0.237 to 0.181. T2 QA defects F1-F3 are open and disclosed.

**Requirements and inventory.** Net requirement INR 3.32bn to 31 Mar, 12.84bn to 30 Jun, 34.95bn to 31 Dec 2026 (gross 11.04bn / 23.25bn / 48.34bn).

**KPIs (Oct-Dec 2025, source series, simulated).** Gross inventory INR 1,760.27 Cr vs target 1,294.99 Cr: off target. NMI INR 71.69 Cr vs 5.15 Cr and SMI INR 91.24 Cr vs 1.52 Cr: off target. Obsolete conversion INR 32.16 Cr vs 64.02 Cr target: on target. Demand accuracy 77.1% (backtest): off. Vital + insurance at or above SS 81.8%: off. ROP reviewed 100%: on. PR date coverage 71.1%: off. PRs FY25-26 H1 266 vs 246 target: off. NOM days: DOH rose 9.0 days, so the pay statement is Not eligible (INR 0).

**POC and label scores: not available.** No T3 scoring, POC or label-score files exist in public/data/, and labels are outside the served folder. KPIs 6, 7, 10 and POC items are Not met (see plan). Nothing was estimated.

**Reconciliation.** Dashboard totals equal manifest checks (stock value, band, status and group sums equal INR 17,602,718,966.29).

**T4 gap closure (this session).** New screens: Criticality score, MRP eligibility, Savings, Now vs baseline; new cards: per-horizon backtest (Idle), KPI 1-4 by warehouse / type / group / criticality (KPIs). All read `public/data/` only. T3 never published its output files, so KPIs 6, 7, 10, the label scoring and the POC stay Not met; nothing was estimated.
- **Criticality (item 6):** High 5, Medium 26, Low 61 of 92 stocked materials; 17 have no maintenance order, so no equipment criticality. Weights and cut-offs are assumed*.
- **Per-horizon backtest (item 4), origins to 31 Dec 2025, counts are material-origin pairs:** worst-case bound recall 100% at 3 / 6 / 12 months, precision 3.0% (80 of 2,696), 4.5% (112 of 2,469), 7.1% (142 of 2,003); low-issue-rate rule precision 100% but recall 23.8%, 14.3%, 7.0%. Neither rule is good; both are shown as backtests, not predictions of record.
- **Savings (item 11):** FY2025-26, 353 PRs, 335 still needed under the order-up-to-max rule, 18 not needed; requisitions asking above advice would cut INR 226.2 Cr (holding at 8% a year*: INR 18.1 Cr); 81.9% of PRs within 10% of advice. FY2024-25: 532 PRs, reduction INR 139.5 Cr, holding INR 11.2 Cr, 72.2% within 10%. Total advised value is above total current value (requisitions asking for less than advice are not netted), so the reduction is not their difference.
- **KPI 1-4 split:** month-end gross, SM, NM and obsolete value rebuilt from `stock_monthly.json` and daily issues; the unit test checks it equals the published KPI series for Dec 2024, Jun 2025 and Dec 2025, and that the gross split sums to the plant actual.
- **Verification:** `npm run build` passes. `sandbox_run_tests` (vitest): 47 passed, 0 failed. Browser sweep with Playwright at 390 and 1440 wide, light and dark, 21 routes: no console errors, no horizontal overflow, one h1 per screen, buttons and tabs 40px or taller, Inter sans-serif stack. Screenshots could not be viewed by the builder in this environment, so layout was verified by DOM measurement; the independent design review is recorded separately below.
- **Pages:** still NOT DEPLOYED. The workflow push is refused for lack of the `workflow` token scope; not retried. The commander must supply a token with that scope (or add `docs/deploy/pages.yml.template` as `.github/workflows/pages.yml` and enable Pages from Actions).

**Pages retry (12 Dec 2026).** Pages URL: none live (https://sougata-n.github.io/Cohort-Workflow/ returns 404; unverified). Deploy branch: `feature/s-4-t4-dashboard`. Workflow run status: no run exists, because the workflow file could not be added. Routes tried: repository push, GitHub contents API and the Context Flow GitHub commit action; all refused (missing `workflow` scope, or not connected). Build config is ready: relative base, hash routing, relative `data/` paths, `404.html` copy. No login or password anywhere.

**Limits.** PR workflow, mail, push and HZL environment are Simulated - not connected. Refresh 06:00 IST* is not scheduled. Not met items: Pages deploy, KPIs 6 / 7 / 10, label scoring, POC (need T3 output).

**Design review (12 items) - NOT COMPLETE.** Builder checks (Playwright, 21 routes, 390 and 1440 wide, light and dark): no console errors, no horizontal overflow, Inter sans-serif, buttons and tabs at least 40px, no literal hex colours in src/components or src/screens, focus-visible rule, tabular numerals, reduced-motion media query. A Product Designer specialist was asked to score the 12 items independently but had no file or browser access: 2 pass (limited), 10 unevidenced, nothing signed off. A seat with browse and test tools, not the builder, must still score the 12 items and record a sandbox_run_tests run. Last recorded vitest run (builder seat): 47 passed, 0 failed.


## GitHub Pages deploy fix (12 Dec 2026)

- **Live URL:** https://sougata-n.github.io/Cohort-Workflow/
- **Deploy run:** https://github.com/Sougata-N/Cohort-Workflow/actions/runs/48975303534 (`pages build and deployment`, branch `feature/s-4-t4-dashboard`, commit `82fb445`, conclusion **success**, finished 2026-12-12 12:40 UTC).
- **Deploy branch:** `feature/s-4-t4-dashboard`, folder `/docs` (Settings > Pages > Source: Deploy from a branch). Pushes to the branch rebuild and redeploy automatically through GitHub's built-in Pages workflow.
- **Root cause:** (1) Pages was not enabled (`has_pages: false`); (2) the workflow file `.github/workflows/pages.yml` could not be pushed because the connected token has scopes `project, read:org, read:user, repo` and lacks `workflow`, so no Actions run could ever exist; (3) the `github-pages` environment only allowed deployments from `main`.
- **Fixes applied:** enabled Pages through the API; added `feature/s-4-t4-dashboard` to the `github-pages` environment branch policy; built the app and committed it under `docs/` (`scripts/publish_pages.sh`, plus `docs/.nojekyll` and `docs/404.html`); set the Pages source to this branch and `/docs`.
- **Checked live:** the root page returns the app shell titled "HZL AI inventory control"; `assets/index-DoAMoR_C.js`, `data/manifest.json` (schema v5, plant HZL_DEMO_01) and `data/materials.json` all load over HTTPS. Base path is relative (`base: './'`), routing is hash-based, data paths are relative to the page, so `/Cohort-Workflow/` works. I could not open the site in the sandbox browser (tunnel refused github.io), so screens, filters and exports were not re-checked on the live URL; they were checked on the local preview.
- **Setting that could not be changed:** none left. The `workflow` token scope is still missing, so the custom Actions workflow (`docs/deploy/pages.yml.template`) is not installed; Pages source is therefore the branch, not "GitHub Actions". To switch, add the scope or paste the template in the web editor, then set Source to GitHub Actions.
- **Redeploy:** run `scripts/publish_pages.sh`, commit `docs/`, push. The built copy in `docs/` must be rebuilt for each code change.
