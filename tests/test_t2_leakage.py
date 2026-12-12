"""T2 QA: no train/test leakage. Everything evaluated on 2025 must be derivable from data up to 2024-12-31."""
import numpy as np
import pandas as pd
import pytest
from t2util import daily, frame, meta

TRAIN_END = pd.Timestamp("2024-12-31")


def classify(x, idx):
    """Re-implementation of the documented rule (series_classification.json note; scripts/t2_backtest.py)."""
    x = np.asarray(x, float)
    nz = np.flatnonzero(x > 0)
    if len(nz) == 0:
        return "no_movement"
    zs = float((x == 0).mean())
    mon = pd.Series(x, index=idx).resample("MS").sum()
    mcv = float(mon.std() / mon.mean()) if mon.mean() > 0 else None
    y1, y0 = x[-365:].sum(), x[-730:-365].sum()
    adi = len(x) / len(nz)
    cv2 = float((x[nz].std() / x[nz].mean()) ** 2) if len(nz) > 1 else 0
    if x[-180:].sum() == 0 or (y0 > 0 and y1 / y0 < 0.6):
        return "declining"
    if (adi >= 1.32 and cv2 >= 0.49) or zs >= 0.4:
        return "intermittent"
    if mcv is not None and mcv > 0.35:
        return "variable"
    return "steady"


@pytest.fixture(scope="module")
def cls():
    return frame("series_classification").set_index("material_id")


def test_classification_is_labelled_train_only(cls):
    assert set(cls.classified_on) == {"train 2022-01-01..2024-12-31 only"}


def test_classification_reproduced_from_train_window_only(cls):
    p = daily()
    tr = p[p.index <= TRAIN_END]
    bad = [m for m in cls.index if classify(tr[m].values, tr.index) != cls.loc[m, "demand_type"]]
    assert not bad, f"classification not reproducible from 2022-2024 data: {bad}"


def test_leakage_check_is_sensitive():
    """Guard for the guard: classifying with 2025 included must change at least one series, else the test above proves nothing."""
    p = daily()
    tr = p[p.index <= TRAIN_END]
    cls = frame("series_classification").set_index("material_id")
    changed = [m for m in cls.index if classify(p[m].values, p.index) != classify(tr[m].values, tr.index)]
    assert changed, "2025 data does not change any classification; the leakage test is not discriminating"


def croston_sba(x, alpha=0.1):
    z = pr = None
    q = 1
    for v in np.asarray(x, float):
        if v > 0:
            if z is None:
                z, pr = v, q
            else:
                z += alpha * (v - z)
                pr += alpha * (q - pr)
            q = 1
        else:
            q += 1
    return 0.0 if z is None else z / pr * (1 - alpha / 2)


def test_holdout_scope_and_actuals():
    h = frame("forecast_holdout")
    assert h.ds.min() == "2025-01-01" and h.ds.max() == "2025-12-31"
    assert h.groupby("material_id").size().eq(365).all()
    p = daily()
    a = p.loc["2025-01-01":"2025-12-31"]
    got = h.pivot(index="ds", columns="material_id", values="actual_qty")
    got.index = pd.to_datetime(got.index)
    diff = (got - a[got.columns]).abs().to_numpy().max()
    assert diff == 0, "holdout actuals differ from consumption_daily (261-262 net)"


def test_baselines_use_only_training_window():
    """naive / seasonal naive / mean rate / Croston must equal what the 2022-2024 data alone gives."""
    h = frame("forecast_holdout")
    p = daily()
    tr = p[p.index <= TRAIN_END]
    for mid, g in h.groupby("material_id"):
        g = g.sort_values("ds")
        x = tr[mid]
        assert np.allclose(g.naive_qty, x.iloc[-1], atol=1e-3), mid
        assert np.allclose(g.seasonal_naive_qty.values, x.iloc[-365:].values, atol=1e-3), mid
        assert np.allclose(g.mean_rate_qty, x.iloc[-365:].mean(), atol=1e-3), mid
        assert np.allclose(g.croston_sba_qty, croston_sba(x.values), atol=1e-3), mid


def test_model_not_fitted_to_holdout():
    """A model that saw 2025 would show near-zero error on it. Its holdout error must sit in a plausible out-of-sample range."""
    h = frame("forecast_holdout")
    wape = (h.actual_qty - h.context_flow_model_qty).abs().sum() / h.actual_qty.abs().sum()
    assert wape > 0.02, f"holdout WAPE {wape:.4f} is suspiciously low, check for leakage"


def test_training_window_declared_in_manifest():
    from conftest import load
    m = load("manifest.json")["t2_forecast"]
    assert m["predictionLength"] == 365 and m["preset"] == "fast" and m["engine"] == "onprem" and m["primaryMetric"] == "RMSE"
    assert meta("forecast_holdout")["grain"].startswith("material x plant x day, 2025-01-01..2025-12-31 (BACKTEST: model trained on 2022-2024 only")


def test_forecast_covers_only_the_future():
    f = frame("forecast")
    assert f.ds.min() == "2026-01-01" and f.ds.max() == "2026-12-31"
    assert f.groupby("material_id").size().eq(365).all()
    assert f.plant_id.eq("HZL_DEMO_01").all()


def test_correction_inputs_never_look_ahead():
    """Each replay factor is a function of the basis month (month-1) only: recompute it from holdout data truncated at the basis month."""
    from t2util import correction_rule
    h = frame("forecast_holdout").assign(month=lambda d: d.ds.str[:7])
    adj = frame("forecast_adjustment")
    rep = adj[adj.period_kind == "replay_2025"]
    mo = h.groupby(["material_id", "month"])[["actual_qty", "chosen_qty"]].sum()
    for r in rep.itertuples():
        assert r.basis_month < r.month
        a, o = mo.loc[(r.material_id, r.basis_month)]  # columns: actual_qty, chosen_qty
        trig, f, _ = correction_rule(o, a)
        assert trig == bool(r.corrected), (r.material_id, r.month)
        if trig and f is not None: assert abs(f - r.factor) < 5e-4, (r.material_id, r.month)
