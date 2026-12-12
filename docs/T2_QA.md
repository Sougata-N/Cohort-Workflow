# T2 QA: forecast, backtest and requirement number checks

Run: `python3 -m pytest -q tests` on `feature/s-2-t2-forecast` (7540db6 + QA tests). Result: **119 passed, 3 failed, 1 skipped** (the skip is a T1 test that needs raw/ for a different file). The T2 reproducibility tests ran (raw/ present).

Verdict: **FAIL - back to Protego.** Three number checks fail; all are real defects in the published data, not test errors.

## Checks (tests/test_t2_*.py)
| Area | Tests | Result |
|---|---|---|
| No train/test leakage: classification reproduced from 2022-2024 only (and shown to change when 2025 is included), baselines (naive, seasonal naive, mean rate, Croston/SBA) equal what 2022-2024 gives, holdout actuals equal consumption_daily, each correction factor depends only on the basis month | test_t2_leakage.py (8) | pass |
| Requirement formula: gross = adjusted forecast + project (maintenance not added again); net = max(0, gross + SS - stock - open PO due); INR = qty x cost; SS recomputed from lead time and 2025 demand; project/PO by due date; PR date rule; non-moving = 0 + reason; report totals equal the file | test_t2_requirement.py (18) | pass |
| Net >= 0 (and the clamp is exercised: rows with raw net < 0 exist and are 0) | test_t2_requirement.py | pass |
| Adjusted values feed the requirement (not original), every correction is listed, non-corrected months identical | test_t2_requirement.py, test_t2_backtest_and_correction.py | pass |
| Metrics reproduce from the holdout (all, per type, 90/180/365d); winner is the lowest-WAPE method per type | test_t2_backtest_and_correction.py | pass |
| Coverage: native 97.9% outside 75-85% and recalibrated in-sample 80.0% (per type 80%) | test_t2_backtest_and_correction.py | pass |
| Correction rule at >20%: edges (exactly 20% no, 20.01% yes, under-forecast too), 0.5-2.0 cap, Jan 2026 factor from Dec 2025 | test_t2_backtest_and_correction.py | pass except F3 |
| Rerun reproducibility: t2_backtest, t2_forecast, t2_publish rerun in a scratch copy give identical rows for all 6 files | test_t2_reproducibility.py (7) | pass |

## Failures (go back to Protego)
- **F1 Out-of-sample band coverage 72.5% (target 75-85%).** The recalibrated band is exactly 80% only in-sample. Fitted on Jan-Jun residuals and tested on Jul-Dec it covers 72.5% (declining 70.9%, steady 72.6%, variable 75.3%). The brief says to recalibrate until the band is in range. The report already discloses it; the band should be widened (for example fit the offsets on out-of-sample residuals, or use a wider quantile pair) and the figures republished with before/after.
- **F2 Negative backtest forecasts.** `forecast_holdout.json` has 454 rows with `chosen_qty` < 0 (HZL1002214, HZL1004440, declining). The 2026 forecast was floored at 0 but the backtest was not, so P10 (floored) sits above the forecast. Floor the holdout chosen/model values the same way and recompute metrics.
- **F3 Correction rule undefined for a non-positive original.** In the replay HZL1002214 deviates by -156% in Sep 2025 but is not corrected, because its original forecast is -15.05 (a consequence of F2). After flooring, the original is 0 and actual > 0; the rule must say what happens (cap at 2.0x of a zero forecast is still 0). Decide and document it, then make the flag consistent.

Not failures, for HZL to confirm: 95% service level for SS, 0.5-2.0 cap, definition of moving item.
