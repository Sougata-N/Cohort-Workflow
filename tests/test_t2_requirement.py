"""T2 QA: requirement formula, net >= 0, adjusted forecast feeds the requirement, INR, safety stock, report totals."""
import re
import numpy as np
import pytest
from t2util import HORIZONS, Z, daily, frame, report_text


@pytest.fixture(scope="module")
def req():
    return frame("requirement_forecast")


@pytest.fixture(scope="module")
def fc():
    return frame("forecast")


def test_one_row_per_material_and_horizon(req):
    assert set(req.horizon_end) == set(HORIZONS)
    assert not req.duplicated(["material_id", "horizon_end"]).any()
    assert req.groupby("material_id").size().eq(3).all()
    assert req.plant_id.eq("HZL_DEMO_01").all()
    assert req.material_id.nunique() == len(frame("materials"))


def test_gross_is_adjusted_forecast_plus_project_only(req):
    """Maintenance is inside the forecast through the covariate and is not added a second time."""
    d = (req.gross_requirement_qty - req.adjusted_forecast_qty - req.project_qty).abs()
    assert d.max() < 1e-3
    assert req.maintenance_note.str.contains("not added again").all()


def test_net_formula(req):
    exp = np.maximum(0, req.gross_requirement_qty + req.safety_stock_qty - req.stock_qty - req.open_po_due_qty)
    assert (exp - req.net_requirement_qty).abs().max() < 1e-3


def test_net_never_negative(req):
    assert (req.net_requirement_qty >= 0).all()
    assert (req.net_requirement_inr >= 0).all()
    assert (req.gross_requirement_qty >= 0).all()
    assert (req.safety_stock_qty >= 0).all()


def test_net_clamp_is_exercised(req):
    """Some rows have stock+PO above need, so max(0, .) must have bitten; otherwise the >=0 test proves nothing."""
    raw = req.gross_requirement_qty + req.safety_stock_qty - req.stock_qty - req.open_po_due_qty
    assert (raw < 0).any()
    assert req.loc[raw < 0, "net_requirement_qty"].eq(0).all()


def test_inr_is_qty_times_unit_cost(req):
    for q, i in (("gross_requirement_qty", "gross_requirement_inr"), ("net_requirement_qty", "net_requirement_inr")):
        assert (req[i] - req[q] * req.unit_cost_inr).abs().max() < 1.0


def test_requirements_monotonic_in_horizon(req):
    """Cumulative from 1 Jan: gross, forecast and project quantities can only grow with the horizon."""
    p = req.pivot(index="material_id", columns="horizon_end", values="gross_requirement_qty")[HORIZONS]
    assert (p.diff(axis=1).iloc[:, 1:] >= -1e-3).all().all()


def test_adjusted_forecast_feeds_requirement(req, fc):
    """Requirement uses adjusted_qty summed to the horizon (not original_qty)."""
    for hz in HORIZONS:
        s = fc[fc.ds <= hz].groupby("material_id")[["adjusted_qty", "original_qty"]].sum()
        r = req[(req.horizon_end == hz) & (req.demand_basis == "forecast")].set_index("material_id").join(s)
        assert (r.adjusted_forecast_qty - r.adjusted_qty).abs().max() < 0.05, hz
        assert (r.original_forecast_qty - r.original_qty).abs().max() < 0.05, hz


def test_adjustment_is_visible_in_requirement(req, fc):
    """At least one corrected material has adjusted != original in the requirement, so the feed is not a no-op."""
    r = req[(req.horizon_end == "2026-12-31") & (req.demand_basis == "forecast")]
    assert ((r.adjusted_forecast_qty - r.original_forecast_qty).abs() > 1).any()
    changed = set(fc.loc[(fc.adjusted_qty - fc.original_qty).abs() > 1e-4, "material_id"])
    moved = set(r.loc[(r.adjusted_forecast_qty - r.original_forecast_qty).abs() > 1e-4, "material_id"])
    assert changed == moved


def test_project_quantities_come_from_projects_by_due_date(req):
    pj = frame("projects").assign(due=lambda d: d.required_date)
    for hz in HORIZONS:
        exp = pj[pj.due <= hz].groupby("material_id").required_qty.sum()
        r = req[req.horizon_end == hz].set_index("material_id").project_qty
        for mid in r.index:
            assert abs(r[mid] - exp.get(mid, 0)) < 1e-3, (mid, hz)


def test_open_po_due_uses_promised_date_and_open_status(req):
    po = frame("open_pos")
    po = po[(po.status != "RECEIVED") & (po.open_qty > 0)]
    for hz in HORIZONS:
        exp = po[po.promised_delivery_date <= hz].groupby("material_id").open_qty.sum()
        r = req[req.horizon_end == hz].set_index("material_id").open_po_due_qty
        for mid in r.index:
            assert abs(r[mid] - exp.get(mid, 0)) < 1e-3, (mid, hz)


def test_stock_is_snapshot_available_qty(req):
    m = frame("materials").set_index("material_id")
    assert (req.stock_qty - req.material_id.map(m.available_qty).fillna(0)).abs().max() < 1e-6


def test_safety_stock_recomputed_from_lead_time_and_demand(req):
    """SS = 1.65 x sqrt(L x sd_d^2 + d^2 x sd_L^2) from PO-to-GR lead mean/spread and 2025 daily demand."""
    lp = frame("lead_times_po").groupby("material_id").lead_days.agg(["mean", "std"])
    d25 = daily().loc["2025-01-01":"2025-12-31"]
    r = req[(req.horizon_end == "2026-12-31") & (req.demand_basis == "forecast")].set_index("material_id")
    for mid, row in r.iterrows():
        lm, ls = lp.loc[mid, "mean"], (lp.loc[mid, "std"] if lp.loc[mid, "std"] == lp.loc[mid, "std"] else 0.0)
        exp = Z * np.sqrt(lm * d25[mid].std() ** 2 + d25[mid].mean() ** 2 * ls ** 2)
        assert abs(exp - row.safety_stock_qty) < 0.01, mid


def test_non_moving_items_carry_zero_demand_and_a_reason(req):
    z = req[req.demand_basis == "zero_non_moving"]
    assert len(z) and z.adjusted_forecast_qty.eq(0).all() and z.safety_stock_qty.eq(0).all()
    assert z.reason.str.len().gt(10).all()
    assert set(z.idle_band_rule) <= {"OBSOLETE", "NM", "NO_MOVEMENT", "SM"}


def test_pr_date_rule(req):
    r = req[req.pr_date.notna()].copy()
    assert len(r)
    exp = (r.need_date.astype("datetime64[ns]") - (r.lead_mean_days + r.lead_std_days).round().astype(int).apply(lambda n: np.timedelta64(n, "D")))
    assert (exp == r.pr_date.astype("datetime64[ns]")).all()
    overdue = r.pr_date <= "2025-12-31"
    assert (r.loc[overdue, "pr_timing"] == "Raise now (overdue)").all()
    assert (r.loc[~overdue, "pr_timing"] == "scheduled").all()


def test_every_requirement_row_has_uom(req):
    assert req.uom.notna().all()
    m = frame("materials").set_index("material_id").uom
    assert (req.uom == req.material_id.map(m)).all()


def test_report_totals_match_the_file(req):
    """docs/REPORT.md states INR totals per horizon; they must equal the file (rounded to bn, 2 dp)."""
    t = req.groupby("horizon_end")[["gross_requirement_inr", "net_requirement_inr"]].sum() / 1e9
    txt = report_text()
    net = [f"{t.loc[h, 'net_requirement_inr']:.2f}bn" for h in HORIZONS]
    gross = [f"{t.loc[h, 'gross_requirement_inr']:.2f}" for h in HORIZONS]
    assert f"net INR {net[0]} to 31 Mar, {net[1]} to 30 Jun, {net[2]} to 31 Dec" in txt
    assert f"gross {gross[0]}bn / {gross[1]}bn / {gross[2]}bn" in txt
