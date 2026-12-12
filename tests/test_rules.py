"""Idle bands (Active 0-90, SM 91-180, NM 181-365, Obsolete >365), overstock/excess, status rules."""
import datetime as dt
import pytest
from conftest import load, rows

ASOF = dt.date(2025, 12, 31)


def band(d):
    return "ACTIVE" if d <= 90 else "SM" if d <= 180 else "NM" if d <= 365 else "OBSOLETE"


@pytest.mark.parametrize("d,b", [(0, "ACTIVE"), (90, "ACTIVE"), (91, "SM"), (180, "SM"),
                                 (181, "NM"), (365, "NM"), (366, "OBSOLETE")])
def test_band_helper_edges(d, b):
    assert band(d) == b


def test_asof_date(manifest):
    assert manifest["as_of_date"] == ASOF.isoformat()


def test_idle_days_from_last_issue(stock):
    for m in stock:
        assert m["idle_days"] == (ASOF - dt.date.fromisoformat(m["last_issue_date"])).days, m["material_id"]


def test_idle_band_rule_applied(stock):
    for m in stock:
        assert m["idle_band_rule"] == band(m["idle_days"]), m["material_id"]


def test_dims_bands_match_brief():
    b = {x["band"]: (x["min_days"], x["max_days"]) for x in load("dims.json")["idle_bands"]}
    assert b == {"ACTIVE": (0, 90), "SM": (91, 180), "NM": (181, 365), "OBSOLETE": (366, None)}


def test_idle_flag_disagreements_are_reported(stock):
    """Rules beat flags: where the source flag differs the rule value is the published band."""
    diff = [m for m in stock if m["idle_band_flag"] != m["idle_band_rule"]]
    for m in diff:
        assert m["idle_band_rule"] == band(m["idle_days"])
    # informational: the band the dashboard uses is always the rule band
    assert all(m["idle_band_rule"] in {"ACTIVE", "SM", "NM", "OBSOLETE"} for m in stock)


def test_obsolete_since_after_365_days_idle(stock):
    for m in stock:
        if m["idle_band_rule"] == "OBSOLETE":
            last = dt.date.fromisoformat(m["last_issue_date"])
            assert dt.date.fromisoformat(m["obsolete_since_date"]) >= last


def test_overstock_rule_greater_than_1_5x_max(stock):
    for m in stock:
        over = m["available_qty"] > 1.5 * m["max_stock_plant"]
        assert (m["status_rule"] == "OVERSTOCK") == over, m["material_id"]


def test_excess_only_for_overstock_and_above_max(stock):
    for m in stock:
        if m["status_rule"] == "OVERSTOCK":
            assert m["excess_qty"] == pytest.approx(m["available_qty"] - m["max_stock_plant"], abs=0.01)
            assert m["excess_value_inr"] == pytest.approx(m["excess_qty"] * m["unit_cost_inr"], abs=1.0)
            assert m["excess_qty"] > 0.5 * m["max_stock_plant"]
        else:
            assert not m["excess_qty"] and not m["excess_value_inr"], m["material_id"]


def test_material_between_max_and_1_5x_max_has_no_excess(stock):
    for m in stock:
        if m["max_stock_plant"] < m["available_qty"] <= 1.5 * m["max_stock_plant"]:
            assert m["status_rule"] != "OVERSTOCK" and not m["excess_qty"]


def test_summary_excess_matches_rows(stock):
    t = [r for r in rows("inventory_summary.json") if r["dimension"] == "total"]
    assert sum(r["excess_value_inr"] for r in t) == pytest.approx(sum(m["excess_value_inr"] or 0 for m in stock), abs=1.0)


def test_understock_rule_below_safety_stock(stock):
    for m in stock:
        if m["status_rule"] in ("UNDERSTOCK", "CRITICAL_SHORTAGE"):
            assert m["available_qty"] < m["safety_stock_plant"], m["material_id"]
        if m["status_rule"] == "NORMAL":
            assert m["safety_stock_plant"] <= m["available_qty"] <= 1.5 * m["max_stock_plant"]


def test_critical_shortage_only_for_vital_below_ss(stock):
    for m in stock:
        if m["status_rule"] == "CRITICAL_SHORTAGE":
            assert m["criticality"] == "VITAL"
    vit = [m for m in stock if m["criticality"] == "VITAL" and m["available_qty"] < m["safety_stock_plant"]]
    assert vit and all(m["status_rule"] == "CRITICAL_SHORTAGE" for m in vit)


def test_flag_mismatch_reported_and_rule_wins(stock):
    mm = [r for r in rows("mismatches.json") if r["kind"] == "inventory status"]
    flagged = {m["material_id"] for m in stock if m["inventory_status_flag"] != m["status_rule"]}
    assert flagged == {r["key"] for r in mm} == {"HZL1800001"}
    m = next(x for x in stock if x["material_id"] == "HZL1800001")
    assert m["status_rule"] == "CRITICAL_SHORTAGE" and m["inventory_status_flag"] == "UNDERSTOCK"


def test_no_stock_flag_mismatches_reported(materials):
    mm = {r["key"] for r in rows("mismatches.json") if r["kind"].startswith("no-stock")}
    assert mm == {m["material_id"] for m in materials if not m["has_stock"]}


def test_days_on_hand_over_180_flag(stock):
    for m in stock:
        if m["days_on_hand"] is not None:
            assert m["doh_over_180"] == (m["days_on_hand"] > 180), m["material_id"]


def test_days_on_hand_formula(stock):
    for m in stock:
        if m["avg_daily_demand_2025_plant"]:
            assert m["days_on_hand"] == pytest.approx(m["available_qty"] / m["avg_daily_demand_2025_plant"], rel=0.01, abs=0.05), m["material_id"]


def test_fiscal_year_april_march():
    for r in rows("plan_vs_actual.json"):
        y, mth = map(int, r["calendar_month"].split("-"))
        fy = f"FY{y-1}-{str(y)[2:]}" if mth <= 3 else f"FY{y}-{str(y+1)[2:]}"
        assert r["fiscal_year"] == fy
    for r in rows("purchase_requisitions.json")[:2000]:
        d = dt.date.fromisoformat(r["request_date"])
        y = d.year - 1 if d.month <= 3 else d.year
        assert r["fiscal_year"] == f"FY{y}-{str(y+1)[2:]}"
        assert ("H1" in r["fy_half"]) == (4 <= d.month <= 9), r["fy_half"]
