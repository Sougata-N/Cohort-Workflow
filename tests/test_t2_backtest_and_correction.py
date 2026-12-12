"""T2 QA: backtest metrics, interval coverage, correction rule at >20%, forecast band sanity."""
import numpy as np
import pytest
from t2util import CAP, THRESHOLD, correction_rule, frame, meta


@pytest.fixture(scope="module")
def hold():
    return frame("forecast_holdout")


@pytest.fixture(scope="module")
def adj():
    return frame("forecast_adjustment")


def wape(a, p):
    return float(np.abs(a - p).sum() / np.abs(a).sum())


# ---------------- metrics
def test_metrics_reproduce_from_holdout(hold):
    mt = frame("forecast_metrics")
    for meth, col in (("model", "context_flow_model_qty"), ("naive", "naive_qty"), ("seasonal_naive", "seasonal_naive_qty"),
                      ("mean_rate", "mean_rate_qty"), ("croston_sba", "croston_sba_qty")):
        row = mt[(mt.level == "all") & (mt.method == meth)].iloc[0]
        assert abs(row.daily_wape - wape(hold.actual_qty, hold[col])) < 2e-4, meth
        assert abs(row.daily_mae - (hold.actual_qty - hold[col]).abs().mean()) < 2e-3, meth
        assert abs(row.bias - (hold[col] - hold.actual_qty).sum() / hold.actual_qty.sum()) < 2e-4, meth


def test_metrics_reported_per_demand_type(hold):
    mt = frame("forecast_metrics")
    for t, g in hold.groupby("demand_type"):
        row = mt[(mt.level == "demand_type") & (mt.key == t) & (mt.method == "model")].iloc[0]
        assert abs(row.daily_wape - wape(g.actual_qty, g.context_flow_model_qty)) < 2e-4, t


def test_windows_90_180_365(hold):
    mt = frame("forecast_metrics")
    for n in (90, 180, 365):
        g = hold[hold.ds <= (np.datetime64("2025-01-01") + np.timedelta64(n - 1, "D")).astype(str)]
        row = mt[(mt.level == f"window_{n}d") & (mt.key == "all") & (mt.method == "model")].iloc[0]
        assert abs(row.daily_wape - wape(g.actual_qty, g.context_flow_model_qty)) < 2e-4, n


def test_winner_is_best_by_type_and_chosen_qty_matches(hold):
    win = meta("forecast_metrics")["winner_by_type"]
    cols = {"model": "context_flow_model_qty", "naive": "naive_qty", "seasonal_naive": "seasonal_naive_qty", "mean_rate": "mean_rate_qty", "croston_sba": "croston_sba_qty"}
    for t, g in hold.groupby("demand_type"):
        scores = {m: wape(g.actual_qty, g[c]) for m, c in cols.items() if not (t == "intermittent" and m == "naive")}
        assert win[t] == min(scores, key=scores.get), f"{t}: published winner {win[t]} is not the lowest-WAPE method"
        assert (g.method_used == win[t]).all()
        assert np.allclose(g.chosen_qty, g[cols[win[t]]], atol=1e-3)


def test_intermittent_never_forecasts_zero(hold):
    win = meta("forecast_metrics")["winner_by_type"]
    if "intermittent" in win:
        assert win["intermittent"] in ("croston_sba", "mean_rate", "model", "seasonal_naive")
        g = hold[hold.demand_type == "intermittent"]
        assert (g.chosen_qty > 0).any()


def test_shutdown_days_are_in_the_backtest(hold):
    mt = frame("forecast_metrics")
    assert set(mt[mt.level == "shutdown"].key) == {"shutdown_days", "normal_days"}
    assert hold.shutdown_day.sum() > 0


# ---------------- coverage band
def test_cf_band_flag_matches_headline(hold):
    assert abs(hold.cf_band_covered.mean() - meta("forecast_metrics")["interval"]["native_p10_p90_coverage"]["all"]) < 1e-9


def test_recalibrated_coverage_flag_is_honest(hold):
    covered = ((hold.actual_qty >= hold.p10_qty) & (hold.actual_qty <= hold.p90_qty)).astype(int)
    assert (covered == hold.recal_band_covered).all()


def test_recalibrated_band_hits_the_80_percent_target(hold):
    """P10-P90 is an 80% band; target window 75-85% (task brief). In-sample the rebuilt band must land inside it."""
    iv = meta("forecast_metrics")["interval"]
    assert 0.75 <= hold.recal_band_covered.mean() <= 0.85
    for t, v in iv["recalibrated_p10_p90_coverage_insample"].items():
        assert 0.75 <= v <= 0.85, t


def test_native_band_was_outside_target_and_was_recalibrated(hold):
    cov = hold.cf_band_covered.mean()
    assert not (0.75 <= cov <= 0.85), "native band is in range, so the recalibration was not needed"
    assert hold.recal_band_covered.mean() != cov


def test_out_of_sample_coverage_is_disclosed_and_in_range():
    """H2-from-H1 coverage is the only honest out-of-sample figure. FAILS if it is below 75%; the report must then say so."""
    iv = meta("forecast_metrics")["interval"]["recalibrated_p10_p90_coverage_out_of_sample_H2_from_H1"]
    assert iv["all"] >= 0.75, f"out-of-sample P10-P90 coverage {iv['all']:.3f} is below the 75-85% target; recalibrate further before relying on the band"


def test_out_of_sample_coverage_reproduces(hold):
    """Recompute: offsets from H1 (Jan-Jun) residuals per demand type, applied to H2 (Jul-Dec)."""
    h = hold.assign(res=lambda d: d.actual_qty - d.chosen_qty)
    h1, h2 = h[h.ds < "2025-07-01"], h[h.ds >= "2025-07-01"]
    qlo, qhi = meta("forecast_metrics")["interval"]["recalibration_before_after"]["after_quantile_levels"]
    q = h1.groupby("demand_type").res.quantile([qlo, qhi]).unstack()
    lo = (h2.chosen_qty + h2.demand_type.map(q[qlo])).clip(lower=0)
    hi = h2.chosen_qty + h2.demand_type.map(q[qhi])
    cov = float(((h2.actual_qty >= lo) & (h2.actual_qty <= hi)).mean())
    pub = meta("forecast_metrics")["interval"]["recalibrated_p10_p90_coverage_out_of_sample_H2_from_H1"]["all"]
    # The published figure was computed from Context Flow model residuals; the chosen method is the model for every type, so they match.
    assert abs(cov - pub) < 0.01
    assert 0.75 <= cov <= 0.85, cov
    ba = meta("forecast_metrics")["interval"]["recalibration_before_after"]
    assert ba["before_plain_p10_p90_out_of_sample_H2_from_H1"]["all"] < 0.75 <= pub


def test_forecast_band_ordered_and_non_negative():
    f = frame("forecast")
    for c in ("original_qty", "adjusted_qty", "p10_qty", "p90_qty", "p10_adjusted_qty", "p90_adjusted_qty", "context_flow_model_qty"):
        assert (f[c] >= 0).all(), c
    assert (f.p10_qty <= f.original_qty + 1e-3).all() and (f.original_qty <= f.p90_qty + 1e-3).all()
    assert (f.p10_adjusted_qty <= f.adjusted_qty + 1e-3).all() and (f.adjusted_qty <= f.p90_adjusted_qty + 1e-3).all()


def test_holdout_band_is_ordered(hold):
    """p10 <= chosen <= p90 on the backtest. A negative chosen forecast (declining series) pushes the floor-clipped p10 above it."""
    bad = hold[(hold.p10_qty > hold.chosen_qty + 1e-3) | (hold.chosen_qty > hold.p90_qty + 1e-3)]
    assert bad.empty, f"{len(bad)} holdout rows have p10 above the chosen forecast (negative chosen_qty on {sorted(bad.material_id.unique())})"


# ---------------- correction rule
def test_threshold_edges():
    assert correction_rule(120.0, 100.0)[0] is False      # exactly 20% -> not > 20%
    assert correction_rule(120.01, 100.0)[0] is True
    assert correction_rule(79.99, 100.0)[0] is True       # under-forecast by > 20% also corrects
    assert correction_rule(80.0, 100.0)[0] is False
    assert correction_rule(300.0, 100.0)[1] == 0.5        # capped
    assert correction_rule(30.0, 100.0)[1] == 2.0


def test_replay_flags_match_the_rule(adj):
    rep = adj[adj.period_kind == "replay_2025"]
    assert set(rep.month) == {"2025-10", "2025-11", "2025-12"}
    for r in rep.itertuples():
        trig = abs(r.basis_deviation) > THRESHOLD
        assert bool(r.corrected) == trig, (r.material_id, r.month, r.basis_deviation)
        if r.corrected and r.correction_method == "additive_shortfall":
            assert r.original_qty <= 0 and r.additive_qty > 0 and abs(r.adjusted_qty - (r.original_qty + r.additive_qty)) < 0.01
        elif r.corrected:
            assert CAP[0] <= r.factor <= CAP[1]
            assert abs(r.adjusted_qty - r.original_qty * r.factor) < 0.01 + 2e-4 * r.original_qty   # factor is published to 4 dp
        else:
            assert r.factor == 1 and r.adjusted_qty == r.original_qty


def test_replay_corrects_the_following_month_by_basis_ratio(adj):
    rep = adj[adj.period_kind == "replay_2025"]
    prev = {"2025-10": "2025-09", "2025-11": "2025-10", "2025-12": "2025-11"}
    assert (rep.basis_month == rep.month.map(prev)).all()
    for r in rep[rep.corrected & (rep.correction_method == "scale")].itertuples():
        # the factor must be reproducible from the basis month alone, uncapped ratio actual/original
        row = rep[(rep.material_id == r.material_id) & (rep.month == r.basis_month)]
        if len(row):  # basis month inside the replay window: its original/actual are published
            x = row.iloc[0]
            assert abs(r.factor - np.clip(x.actual_qty / x.original_qty, *CAP)) < 5e-4


def test_replay_gain_arithmetic(adj):
    rep = adj[adj.period_kind == "replay_2025"]
    gain = (rep.original_qty - rep.actual_qty).abs() - (rep.adjusted_qty - rep.actual_qty).abs()
    assert (gain - rep.gain_qty).abs().max() < 0.02
    cost = frame("materials").set_index("material_id").unit_cost_inr
    assert (rep.gain_qty * rep.material_id.map(cost) - rep.gain_inr).abs().max() < 5.0
    dev = (rep.original_qty - rep.actual_qty) / rep.actual_qty
    assert (dev - rep.deviation).abs().max() < 2e-4


def test_replay_corrections_exist_and_unflagged_rows_are_untouched(adj):
    rep = adj[adj.period_kind == "replay_2025"]
    assert rep.corrected.sum() > 0 and (~rep.corrected).sum() > 0


def test_2026_only_january_can_be_corrected(adj):
    f26 = adj[adj.period_kind == "forecast_2026"]
    assert set(f26.loc[f26.corrected, "month"]) <= {"2026-01"}
    assert f26.loc[~f26.corrected, "factor"].eq(1).all()
    assert (f26.loc[~f26.corrected, "adjusted_qty"] == f26.loc[~f26.corrected, "original_qty"]).all()


def test_2026_january_factor_is_rule_applied_to_december_2025(adj):
    rep = adj[(adj.period_kind == "replay_2025") & (adj.month == "2025-12")].set_index("material_id")
    jan = adj[(adj.period_kind == "forecast_2026") & (adj.month == "2026-01")].set_index("material_id")
    assert len(jan)
    for mid, r in jan.iterrows():
        trig, fac, _ = correction_rule(rep.loc[mid, "original_qty"], rep.loc[mid, "actual_qty"])
        assert bool(r.corrected) == trig, mid
        if fac is not None and trig: assert abs(r.factor - fac) < 5e-4, mid


def test_every_correction_is_listed(adj):
    f26 = adj[(adj.period_kind == "forecast_2026") & adj.corrected]
    f = frame("forecast")
    changed = set(f.loc[(f.adjusted_qty - f.original_qty).abs() > 1e-4, "material_id"])
    assert changed == set(f26.material_id)
    assert not f[f.ds >= "2026-02-01"].assign(d=lambda d: (d.adjusted_qty - d.original_qty).abs()).d.gt(1e-4).any()


def test_adjusted_monthly_totals_match_daily_forecast(adj):
    f = frame("forecast").assign(month=lambda d: d.ds.str[:7]).groupby(["material_id", "month"])[["original_qty", "adjusted_qty"]].sum()
    f26 = adj[adj.period_kind == "forecast_2026"].set_index(["material_id", "month"])
    j = f26.join(f, rsuffix="_daily")
    assert (j.original_qty - j.original_qty_daily).abs().max() < 0.05
    assert (j.adjusted_qty - j.adjusted_qty_daily).abs().max() < 0.05


def test_zero_floor_on_holdout_and_no_negative_rows(hold):
    for c in ("context_flow_model_qty", "chosen_qty", "naive_qty", "seasonal_naive_qty", "mean_rate_qty", "croston_sba_qty", "p10_qty", "p90_qty"):
        assert (hold[c] >= 0).all(), c
    assert hold[hold.material_id.isin(["HZL1002214", "HZL1004440"])].chosen_qty.min() >= 0


def test_hzl1002214_oct_2025_is_corrected_and_feeds_requirement(adj):
    """Original forecast was -15.05 / deviation -156%; after the zero floor the original is 0 with actual 36 in Sep -> additive correction of Oct."""
    r = adj[(adj.period_kind == "replay_2025") & (adj.material_id == "HZL1002214") & (adj.month == "2025-10")].iloc[0]
    assert r.original_qty == 0 and bool(r.corrected) and r.correction_method == "additive_shortfall"
    assert r.basis_month == "2025-09" and r.additive_qty == 36 and r.adjusted_qty == 36
    rq = frame("requirement_forecast")
    f = frame("forecast"); f = f[f.material_id == "HZL1002214"]
    q = rq[(rq.material_id == "HZL1002214")].iloc[0]
    assert abs(q.adjusted_forecast_qty - f[f.ds <= q.horizon_end].adjusted_qty.sum()) < 0.05
