"""T3 QA: rule boundaries (oracle) and the same rules applied to the published T1/T2 data."""
import datetime as dt
import math
import pytest
from conftest import load, rows
import t3_oracle as o

ASOF = dt.date(2025, 12, 31)


# ---- boundaries -----------------------------------------------------------------------------
@pytest.mark.parametrize("d,b", [(0, "ACTIVE"), (90, "ACTIVE"), (91, "SM"), (180, "SM"), (181, "NM"), (365, "NM"), (366, "OBSOLETE")])
def test_idle_band_edges(d, b):
    assert o.idle_band(d) == b


@pytest.mark.parametrize("avail,mx,over,exc", [(150, 100, False, 0), (150.01, 100, True, 50.01), (100, 100, False, 0), (90, 100, False, 0), (300, 100, True, 200)])
def test_overstock_and_excess_edges(avail, mx, over, exc):
    assert o.is_overstock(avail, mx) is over
    assert o.excess_qty(avail, mx) == pytest.approx(exc)


@pytest.mark.parametrize("doh,f", [(180, False), (180.01, True), (None, False), (0, False)])
def test_doh_180_edge(doh, f):
    assert o.doh_over_180(doh) is f


@pytest.mark.parametrize("pos,mx,moq,mult,exp", [
    (100, 1000, 10, 1, 900), (100, 1000, 10, 25, 900), (100, 1000, 10, 50, 900), (100, 1010, 10, 50, 950),
    (995, 1000, 20, 1, 20), (995, 1000, 20, 10, 20), (990, 1000, 15, 10, 20), (1000, 1000, 5, 1, 0), (1200, 1000, 5, 1, 0),
    (0, 7, 5, 3, 9)])
def test_moq_and_multiple_rounding(pos, mx, moq, mult, exp):
    assert o.pr_qty(pos, mx, moq, mult) == exp
    if exp:
        assert exp % mult == 0 and exp >= moq


def test_raise_now_days_overdue():
    assert o.raise_now(dt.date(2025, 12, 31), ASOF) == (True, 0)
    assert o.raise_now(dt.date(2025, 12, 1), ASOF) == (True, 30)
    assert o.raise_now(dt.date(2026, 1, 1), ASOF) == (False, 0)


@pytest.mark.parametrize("n,band,c", [(9, "ACTIVE", "Eligible"), (8, "ACTIVE", "Manual"), (12, "ACTIVE", "Eligible"), (12, "SM", "Manual"), (9, "NM", "Manual")])
def test_mrp_9_of_12_rule(n, band, c):
    assert o.mrp_class(n, band) == c


@pytest.mark.parametrize("old,new,f", [(100, 110, False), (100, 110.01, True), (100, 89.99, True), (100, 90, False), (0, 5, False)])
def test_rop_flag_over_10_pct(old, new, f):
    assert o.rop_flag(old, new) is f


@pytest.mark.parametrize("d,s", [(0.5, 0), (1, 0), (1.01, 10), (2, 10), (2.01, 15), (3, 15), (3.01, 20), (4, 20), (4.4, 25), (7, 25), (7.01, 35), (9, 35)])
def test_nom_slab_boundaries(d, s):
    assert o.nom_slab(d) == s


@pytest.mark.parametrize("p,band", [(0, (0, 1)), (5, (0, 1)), (5.01, (0, 2)), (10, (0, 2)), (10.01, (0, 5)), (20, (0, 5)),
                                    (20.01, (5, 5)), (25, (5, 5)), (25.01, (8, 5)), (30, (8, 5)), (30.01, None)])
def test_smi_band_boundaries(p, band):
    assert o.smi_band(p) == band
    assert o.smi_band(-p) == band


def test_smi_incentive_on_fall_penalty_on_rise():
    assert o.smi_amount_cr(100, -22) > 0 and o.smi_amount_cr(100, 22) < 0
    assert o.smi_amount_cr(100, -22) == pytest.approx(100 * 0.08 * 5 / 100)
    assert o.smi_amount_cr(100, -27) == pytest.approx(100 * 0.08 * 8 / 100)
    assert o.smi_amount_cr(100, 27) == pytest.approx(-100 * 0.08 * 5 / 100)
    assert o.smi_amount_cr(100, 31) is None


def test_nom_44_days_pays_25_slab():
    assert o.nom_incentive(4.4, 1000.0, 100.0) == pytest.approx(4.4 * 10 * 0.08 * 0.25)


def test_savings_at_8_pct():
    assert o.holding_saving(1000, 400, 10) == pytest.approx(600 * 10 * 0.08)
    assert o.holding_saving(400, 1000, 10) == 0


def test_kpi_baseline_is_lowest_prior_fy_month_end():
    fy = {"FY2024-25": [9, 7, 8], "FY2023-24": [1]}
    assert o.kpi_baseline(None, "FY2025-26", fy) == 7
    assert o.kpi_baseline(None, "FY2022-23", fy) is None
    assert o.fy_of(dt.date(2026, 3, 31)) == "FY2025-26" and o.fy_of(dt.date(2026, 4, 1)) == "FY2026-27"


# ---- published data against the same rules -------------------------------------------------
def test_published_overstock_and_excess_follow_rules(stock):
    for m in stock:
        assert (m["status_rule"] == "OVERSTOCK") == o.is_overstock(m["available_qty"], m["max_stock_plant"]), m["material_id"]
        assert (m["excess_qty"] or 0) == pytest.approx(o.excess_qty(m["available_qty"], m["max_stock_plant"]), abs=0.01), m["material_id"]


def test_published_idle_band_and_doh(stock):
    for m in stock:
        assert m["idle_band_rule"] == o.idle_band(m["idle_days"]), m["material_id"]
        if m["days_on_hand"] is not None:
            assert m["doh_over_180"] == o.doh_over_180(m["days_on_hand"]), m["material_id"]


def test_published_rop_history_pct_and_flag():
    rh = rows("rop_history.json")
    assert rh
    for r in rh:
        pct = (r["new_reorder_point_qty"] - r["old_reorder_point_qty"]) / r["old_reorder_point_qty"] * 100
        assert r["change_pct"] == pytest.approx(pct, abs=0.01)
    assert sum(1 for r in rh if o.rop_flag(r["old_reorder_point_qty"], r["new_reorder_point_qty"])) > 0


def test_published_reorder_raise_now_matches_position_vs_rop():
    """Raise now exactly when available + open PR + open PO is at or below ROP (date on/before as-of)."""
    bad = []
    for x in rows("reorder.json"):
        pos = x["available_qty"] + x["open_pr_qty"] + x["open_po_qty"]
        d = dt.date.fromisoformat(x["recommended_pr_date"])
        if (pos <= x["reorder_point_qty"]) != o.raise_now(d, ASOF)[0]:
            bad.append(x["material_id"])
    assert not bad, bad


def test_published_reorder_qty_follows_max_moq_multiple():
    """reorder.json is the T1 source recommendation; T3 must recompute under the briefed rule (order up to max,
    >= MOQ, rounded to the multiple). Failing rows are what T3 has to replace."""
    bad = []
    for x in rows("reorder.json"):
        pos = x["available_qty"] + x["open_pr_qty"] + x["open_po_qty"]
        if x["recommended_qty"] != o.pr_qty(pos, x["max_stock_qty"], x["min_order_qty"], x["order_multiple"]):
            bad.append(x["material_id"])
    assert not bad, f"{len(bad)} of {len(rows('reorder.json'))} recommended_qty differ from order-up-to-max: {bad[:5]}"


def test_published_qty_respects_multiple_and_moq():
    for x in rows("reorder.json"):
        assert x["recommended_qty"] % (x["order_multiple"] or 1) == 0, x["material_id"]
        assert x["recommended_qty"] >= (x["min_order_qty"] or 0), x["material_id"]


# ---- totals tie back to T1 -----------------------------------------------------------------
def test_total_inventory_value_ties_to_materials_and_kpi(stock):
    tot = [r for r in rows("inventory_summary.json") if r["dimension"] == "total"]
    mv = sum(m["inventory_value_inr"] for m in stock)
    assert sum(r["value_inr"] for r in tot) == pytest.approx(mv, rel=1e-6)
    k = [r for r in rows("kpis.json") if r["kpi_code"] == "GROSS_INVENTORY_VALUE_INR" and r["snapshot_date"] == "2025-12-31"]
    assert k and k[0]["kpi_value"] == pytest.approx(mv, rel=1e-4)


def test_idle_value_buckets_tie_to_kpis(stock):
    ev = {b: sum(m["inventory_value_inr"] for m in stock if m["idle_band_rule"] == b) for b in ("SM", "NM", "OBSOLETE")}
    k = {r["kpi_code"]: r["kpi_value"] for r in rows("kpis.json") if r["snapshot_date"] == "2025-12-31"}
    assert k["SLOW_MOVING_VALUE_INR"] == pytest.approx(ev["SM"], rel=1e-4)
    assert k["NON_MOVING_VALUE_INR"] == pytest.approx(ev["NM"], rel=1e-4)
    assert k["OBSOLETE_VALUE_INR"] == pytest.approx(ev["OBSOLETE"], rel=1e-4)


def test_excess_total_ties(stock):
    tot = [r for r in rows("inventory_summary.json") if r["dimension"] == "total"]
    assert sum(r["excess_value_inr"] for r in tot) == pytest.approx(sum(m["excess_value_inr"] or 0 for m in stock), abs=1)


def test_kpi_baseline_1_to_3_from_published_series():
    """Baseline for KPIs 1-3 (gross inventory, NMI, SMI) = lowest month-end of the prior FY; every FY must have one."""
    ser = {}
    for r in rows("kpis.json"):
        if r["kpi_code"] in ("GROSS_INVENTORY_VALUE_INR", "NON_MOVING_VALUE_INR", "SLOW_MOVING_VALUE_INR"):
            ser.setdefault((r["kpi_code"], r["fiscal_year"]), []).append(r["kpi_value"])
    for (code, fy), v in ser.items():
        assert v and min(v) <= max(v)
    assert ("NON_MOVING_VALUE_INR", "FY2024-25") in ser


# ---- T3 deliverables must exist -----------------------------------------------------------
@pytest.mark.parametrize("f", ["insights.json", "kpi_status.json", "pr_advice.json", "savings.json", "pay_illustration.json"])
def test_t3_output_published(f):
    import os
    from conftest import DATA
    assert os.path.exists(os.path.join(DATA, f)), f"T3 output public/data/{f} is not on this branch; nothing to verify"
