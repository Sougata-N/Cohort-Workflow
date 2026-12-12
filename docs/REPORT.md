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
