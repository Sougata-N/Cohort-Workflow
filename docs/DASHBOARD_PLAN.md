# Dashboard plan - requirement checklist and status

Status values: **Met** (a screen shows it from public/data/), **Simulated** (a working demo labelled "Simulated - not connected"), **Not met** (not shown, reason given), **Outside dashboard** (belongs to another ticket or to HZL).
Screens: Overview `#/`, Visibility `#/visibility`, Idle and obsolete `#/idle`, MTD / YTD `#/mtd-ytd`, Demand forecast `#/forecast`, Backtest `#/backtest`, Requirement forecast `#/requirements`, Reorder and PR workflow `#/reorder`, ROP history `#/rop`, Alerts `#/alerts`, Notifications `#/notifications`, Budget `#/budget`, KPIs `#/kpis`, Milestones `#/milestones`, Reports `#/reports`, Data quality `#/data`, All materials `#/materials`.

Bindings read only `public/data/` (loader `src/data/loader.ts`; selectors in `src/data/*.ts`). Plant HZL_DEMO_01, ZSPR and ZSPN only. Findings that the published T3 output does not exist in `public/data/` (no insights, KPI-scoring, label-scoring, POC or savings file) drive most Not met rows below: nothing is invented to fill them.

## T1 data and scope
| Item | Screen / element | Binding | Status | Reason |
|---|---|---|---|---|
| Plant HZL_DEMO_01 only | Sidebar, filter bar | dims.json plant | Met | Single plant shown by name; no plant filter |
| ZSPR / ZSPN only | All screens | materials.json material_type | Met | Type filter offers only these two |
| No-stock codes marked, not in totals | Data quality: No-stock codes | materials.json in_totals=false | Met | 5 codes listed, excluded everywhere |
| UoM on quantity rows | Every quantity | uom column | Met | Quantities shown per EA / SET / L, never added across units |
| Idle bands 0-90 / 91-180 / 181-365 / >365 | Overview, Idle | idle_band_rule | Met | Rules decide; flags compared in Data quality |
| Rules beat flags; report mismatches | Data quality | mismatches.json | Met | |
| Overstock >1.5x max; excess above max, overstock only | Overview, Visibility | available_qty, max_stock_plant, excess_value_inr | Met | `isOverstock`, `excessValue` |
| FY Apr-Mar, halves | KPIs 12, Budget | fiscalYear() | Met | |
| Assumed items keep * | Everywhere | | Met | |
| Refresh 06:00 IST daily, last / next | Header strip on every screen | manifest.json refresh | Met | Shown as NOT scheduled: no scheduler is connected |
| Credentials excluded from published files | public/data | | Outside dashboard | T1 ticket; the dashboard reads no credentials |
| PR / mail / push / HZL environment | Reorder, Notifications | | Simulated | Labelled "Simulated - not connected" |

## T2 forecast
| Item | Screen / element | Binding | Status | Reason |
|---|---|---|---|---|
| Forecast 2026 with band, horizon, dates | Demand forecast | forecast.json | Met | Band drawn for one material only: bounds are never summed |
| Forecast shutdown shading | Forecast, Overview, trends | shutdowns.json | Met | Amber bands |
| Classification, covariates used | Backtest, Reports | forecast_metrics.json, REPORT.md | Met | Said in notes; covariates listed in docs/REPORT.md |
| Backtest MAE / WAPE / bias; 90/180/365d; by group / XYZ / type; vs naive, seasonal naive | Backtest | forecast_metrics.json | Met | Labelled Backtest |
| P10-P90 coverage, before / after recalibration | Backtest | forecast_metrics.json interval | Met | Out of sample 72.5%, below target, shown as such |
| Shutdown-day accuracy | Backtest breakdown "Shutdown vs normal days" | forecast_metrics.json | Met | |
| Per demand type fallback | Backtest note | winner_by_type | Met | Model won every type; no fallback triggered |
| Oct-Dec 2025 correction: original / actual / deviation / adjusted / gain | Backtest | forecast_adjustment.json replay_2025 | Met | Repeatable via scripts |
| 2026 both versions, list of corrections | Forecast | forecast_adjustment.json, forecast.json | Met | |
| Requirement to 31 Mar / 30 Jun / 31 Dec, gross and net, INR | Requirement forecast | requirement_forecast.json | Met | |
| Project requirements separate | Requirement forecast | projects.json | Met | |
| Non-moving / obsolete: 0 plus planned, reason | Requirement forecast | demand_basis, reason | Met | |
| Lead-time spread sets timing, SS, PR dates | Requirement forecast, ROP | lead_mean_days, lead_std_days | Met | |
| Experiment, model, RMSE vs baselines | docs/REPORT.md | | Outside dashboard | Report content, not a screen |
| T2 QA failures F1-F3 (band 72.5%, negative holdout, undefined correction on zero forecast) | Backtest notes | | Not met | Open defects in the T2 data, disclosed on screen; not fixed in T4 (public/data is read-only here) |

## T3 insights
| # | Item | Screen | Status | Reason |
|---|---|---|---|---|
| 1 | 3 month-ends: open + GR - forecast, min 0; backtest | Visibility | Met (projection); backtest Not met | Open PO due used; GR history not netted; no stock-level backtest published |
| 2 | Understock, critical shortage, overstock, DOH > 180 | Visibility, Overview | Met | |
| 3 | SM / NM / obsolete value; obsolete conversion by FY* | Idle | Met | Value is today's stock value by obsolete-since FY |
| 4 | Active to SM / NM in 3 / 6 / 12 months + risk | Idle | Met: worst-case rule bound plus per-horizon backtest (3 / 6 / 12 months, origins to 31 Dec 2025, found / missed / false alarms, precision and recall for two fixed rules). Risk ranking by likelihood Not met | `src/data/horizonBacktest.ts`, `src/components/HorizonBacktest.tsx`. Rule-based, labelled Backtest; the label-file scoring needs T3 output |
| 5 | PR date, qty to max with MOQ / multiple, Raise now, days overdue, shutdown, PR type | Reorder | Met | Rule in `reorderRules.ts`; tested |
| 6 | H/M/L criticality score (material AND equipment) | Criticality score | Met (rule, weights assumed*) | Equipment criticality from `maintenance.json` (highest criticality among equipment whose orders list the material); `src/data/criticality.ts` |
| 7 | Alerts with severity, owner, action, Rule / Prediction | Alerts | Met for 8 types | Predicted SM / NM and excess-on-order alerts not built |
| 8 | MRP eligible vs manual (>= 9 of 12 months) | MRP eligibility | Met | Net consumption by month from `consumption_daily.json`; `src/screens/Mrp.tsx`, selector `mrpEligibility` |
| 9 | ROP history; suggested ROP / SS vs current, flag > 10% | ROP history | Met | |
| 10 | Duplicates in group by text, score, Needs review | Data quality | Met | Not scored against labels |
| 11 | Savings: current vs advised quantity, PR count, 8% holding | Savings | Met as a rule: advised quantity = order up to max, MOQ, multiple | `src/data/savings.ts`; plant parameters as of 31 Dec 2025 applied to older PRs*; not realised savings |
| 12 | Opportunity: excess + SM / NM / obsolete once, % vs 10%, editable target | Idle | Met; 3 / 6 / 12 month release Not met | No disposal schedule in the data |
| 13 | Budget vs actual CY2024, CY2025 by month / quarter / FYTD, category > group > type; PO, GR from plan_vs_actual; explain variances | Budget | Met | Warehouse and material N/A; variance causes not in data |
| 14 | KPIs baseline / target / actual / status / period; history vs target | KPIs | Met for 1-5, 8, 9, 11-13; KPI 1-4 by warehouse, type, group and criticality Met; 6, 7, 10 Not met | KPI 1-4 split rebuilt from `stock_monthly.json` + daily issues (reproduces the published series, tested). 6, 7, 10 need T3 scoring output, absent |
| 15 | Now vs baseline: inventory, stock-outs, % PRs per advice, accuracy, WC, SM / NM / obsolete | Now vs baseline | Met; PRs per advice is rule advice, not adoption (no adoption data) | `src/screens/NowVsBaseline.tsx` |
| 16 | Variable pay (illustrative), NOM slabs, SMI bands, quarter statement | KPIs | Simulated | Computed from the briefed rules; Oct-Dec 2025 is Not eligible (DOH and SMI rose) |
| 17 | POC pred vs act vs 90%; label scoring of 3, 4, 10 | Milestones (cumulative) | Not met for scoring | Labels are outside the served folder by design; scoring needs T3 output |

## T4 dashboard
| Item | Screen | Status | Reason |
|---|---|---|---|
| All outputs plus Overview (turnover), Visibility, MTD / YTD per UoM*, Notifications, Milestones, Reports | 17 screens | Met | |
| Drill and filter WH > category > group > material + type, criticality, class, shutdown, PR type | Filter bar, URL kept | Met | Material-level screens apply all; screens with files lacking a dimension list the filters not applied |
| Tiles follow filters and say which do not | Tiles, filter bar note | Met | |
| PR flow Suggested > Under review > Approved / Rejected, comments, history, export | Reorder | Simulated | Local storage |
| Notifications: centre, push and email preview, role recipients | Notifications | Simulated | Nothing is sent |
| CSV on all tables; print per process and summary | Every table; Reports | Met | Print uses the browser |
| Milestones POC 3m, Integration 1m, Q1-Q4, Year 1, cumulative predicted vs actual | Milestones | Met | Dates assumed*; actuals only to as-of date |
| As-of, last / next refresh on all screens | Header strip | Met | |
| "Variance = Plan - PO" (+ means under plan) | Header strip, Budget | Met | |
| Flag pipeline-covered below-ROP | Visibility, Reorder | Met | |
| Shade shutdowns; label backtests | Charts; Tag component | Met | |
| docs/OPERATIONS.md, DASHBOARD_PLAN.md, REPORT.md | docs/ | Met | |
| GitHub Pages deploy from the dashboard branch with Actions | `.github/workflows/pages.yml` | Met (branch-based) | Live at https://sougata-n.github.io/Cohort-Workflow/, run https://github.com/Sougata-N/Cohort-Workflow/actions/runs/48975303534. The custom Actions workflow is not installed (token lacks `workflow` scope); GitHub's built-in Pages build deploys `/docs` on each push. Template kept at `docs/deploy/pages.yml.template` |
| No password / login / access control | App | Met | None built; all screens open by URL |
| Server features simulated, limits reported | Reorder, Notifications, Reports | Simulated | Limits in OPERATIONS.md |

## GAPS (data the dashboard cannot show, never filled)
No T3 insight / scoring / savings / POC-score files in public/data/; no equipment criticality; no stock-level forecast backtest; no per-horizon obsolescence backtest; no warehouse or material key in budgets; no variance cause codes; no 2026 actuals.
