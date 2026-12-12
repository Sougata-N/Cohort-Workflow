"""Totals reconcile to rows; summary cuts agree; consumption netting and zero fill."""
import csv, os, datetime as dt, collections
import pytest
from conftest import ROOT, load, rows

TOL = 1.0


def test_no_stock_codes_marked_and_excluded(materials):
    ns = [m for m in materials if not m["has_stock"]]
    assert len(ns) == 5
    for m in ns:
        assert m["in_totals"] is False
        assert m["inventory_value_inr"] is None and m["available_qty"] is None
        assert m["idle_band_rule"] == "NO_MOVEMENT" and m["status_rule"] == "NO_STOCK"
    assert all(m["in_totals"] for m in materials if m["has_stock"])


def test_total_value_equals_row_sum_and_manifest(materials, manifest):
    tot = sum(m["inventory_value_inr"] for m in materials if m["in_totals"])
    assert abs(tot - manifest["checks"]["inventory_value_inr_total"]) < TOL
    assert manifest["checks"]["materials_with_stock"] == sum(m["in_totals"] for m in materials) == 92


def test_value_equals_qty_times_cost(stock):
    for m in stock:
        assert abs(m["available_qty"] * m["unit_cost_inr"] - m["inventory_value_inr"]) < 1.0, m["material_id"]


@pytest.mark.parametrize("dimension,field", [
    ("idle_band_rule", "idle_band_rule"), ("status_rule", "status_rule"),
    ("material_type", "material_type"), ("material_group", "material_group"),
    ("criticality", "criticality"), ("storage_location_id", "storage_location_id"),
])
def test_summary_cut_reconciles(stock, dimension, field):
    s = [r for r in rows("inventory_summary.json") if r["dimension"] == dimension]
    assert s
    assert abs(sum(r["value_inr"] for r in s) - sum(m["inventory_value_inr"] for m in stock)) < TOL
    by = collections.defaultdict(float)
    cnt = collections.Counter()
    for m in stock:
        k = (m[field], m["uom"])
        by[k] += m["inventory_value_inr"]; cnt[k] += 1
    assert {(r["key"], r["uom"]) for r in s} == set(by)
    for r in s:
        k = (r["key"], r["uom"])
        assert abs(by[k] - r["value_inr"]) < TOL, (dimension, k)
        assert cnt[k] == r["materials"]


def test_summary_total_per_uom_not_mixed(stock):
    tot = [r for r in rows("inventory_summary.json") if r["dimension"] == "total"]
    assert {r["uom"] for r in tot} == {m["uom"] for m in stock}
    for r in tot:
        q = sum(m["available_qty"] for m in stock if m["uom"] == r["uom"])
        assert abs(q - r["qty"]) < 0.01


def test_warehouse_stock_reconciles(stock):
    w = rows("warehouse_stock.json")
    assert len(w) == len(stock)
    assert abs(sum(r["inventory_value_inr"] for r in w) - sum(m["inventory_value_inr"] for m in stock)) < TOL
    sm = {m["material_id"]: m for m in stock}
    for r in w:
        assert r["available_qty"] == sm[r["material_id"]]["available_qty"]
        assert r["storage_location_id"] == sm[r["material_id"]]["storage_location_id"]


def test_source_kpi_matches_dec25_gross(manifest):
    assert abs(manifest["checks"]["kpi_vs_materials_value_diff_inr"]) < TOL
    k = [r for r in rows("kpis.json") if r["snapshot_date"] == "2025-12-31"]
    assert k


def test_dec25_closing_qty_matches_available(stock):
    sm = {m["material_id"]: m["available_qty"] for m in stock}
    last = {r["material_id"]: r["closing_qty"] for r in rows("stock_monthly.json") if r["snapshot_date"] == "2025-12-31"}
    assert last == sm


def test_plan_variance_is_plan_minus_po():
    for r in rows("plan_vs_actual.json"):
        assert abs(r["variance_inr"] - (r["plan_value_inr"] - r["actual_po_value_inr"])) <= 0.02, r
    assert "Plan - PO" in load("plan_vs_actual.json")["definition"]


def test_budget_variances():
    for r in rows("budgets.json"):
        assert abs(r["consumption_variance_inr"] - (r["consumption_budget_inr"] - r["actual_consumption_inr"])) <= 1.0 or \
               abs(r["consumption_variance_inr"] - (r["actual_consumption_inr"] - r["consumption_budget_inr"])) <= 1.0


def test_open_po_pipeline_reconciles():
    po = [r for r in rows("purchase_orders.json") if r["open_qty"] and r["open_qty"] > 0]
    op = rows("open_pos.json")
    assert len(op) == len(po) == 59
    assert abs(sum(r["pipeline_value_inr"] for r in op) - 7068768561.29) < TOL
    pipe = {r["material_id"]: r for r in rows("pipeline.json")}
    q = collections.defaultdict(float)
    for r in op: q[r["material_id"]] += r["open_qty"]
    for k, v in q.items(): assert abs(pipe[k]["open_po_qty"] - v) < 0.01


def test_snapshot_on_order_mismatches_listed(manifest):
    pipe = rows("pipeline.json"); mm = [r for r in rows("mismatches.json") if r["kind"].startswith("open PO qty")]
    diff = {r["material_id"] for r in pipe if abs(r["open_po_qty"] - r["snapshot_on_order_qty"]) > 0.001}
    assert diff == {r["key"] for r in mm} and len(diff) == 7


def test_po_gr_consistency():
    pos = rows("purchase_orders.json"); gr = collections.defaultdict(float)
    for g in rows("goods_receipts.json"): gr[(g["po_number"], g["po_item"])] += g["received_qty"]
    for p in pos:
        assert abs(gr.get((p["po_number"], p["po_item"]), 0) - p["received_qty"]) < 0.01, p["po_number"]


def test_lead_times_non_negative():
    assert all(r["lead_days"] >= 0 for r in rows("lead_times_po.json")) if "lead_days" in load("lead_times_po.json")["columns"] else True
    assert all(r["lead_min_days"] >= 0 for r in rows("lead_times.json"))


def test_obsolete_since_listed_for_obsolete_materials(stock):
    ob = {m["material_id"] for m in stock if m["idle_band_rule"] == "OBSOLETE"}
    assert ob == {r["material_id"] for r in rows("obsolete_since.json")}
    assert all(m["obsolete_since_date"] for m in stock if m["idle_band_rule"] == "OBSOLETE")


# ---- consumption_daily: netting 261-262, daily grain, zero fill ----
def test_consumption_row_netting():
    cd = rows("consumption_daily.json")
    for r in cd:
        assert abs(r["issue_261"] - r["return_262"] - r["net_consumption"]) < 1e-6
    assert all(r["uom"] for r in cd)


def test_consumption_dense_daily_grid(stock):
    cd = rows("consumption_daily.json")
    days = (dt.date(2025, 12, 31) - dt.date(2022, 1, 1)).days + 1
    assert len(cd) == days * len(stock) == 134412
    assert len({(r["date"], r["material_id"]) for r in cd}) == len(cd)
    assert {r["material_id"] for r in cd} == {m["material_id"] for m in stock}
    assert min(r["date"] for r in cd) == "2022-01-01" and max(r["date"] for r in cd) == "2025-12-31"
    per = collections.Counter(r["material_id"] for r in cd)
    assert set(per.values()) == {days}


def test_consumption_zero_fill():
    cd = rows("consumption_daily.json")
    zeros = [r for r in cd if r["net_consumption"] == 0]
    assert len(zeros) > 10000
    assert all(r["issue_261"] == 0 and r["return_262"] == 0 for r in zeros)


RAW = os.path.join(ROOT, "raw", "consumption.csv")


@pytest.mark.skipif(not os.path.exists(RAW), reason="raw/ download not present (git-ignored)")
def test_consumption_matches_raw_download(manifest):
    raw = {}
    with open(RAW) as f:
        for r in csv.DictReader(f):
            raw[(r["posting_date"], r["material_id"])] = (float(r["issue_261_qty"]), float(r["return_262_qty"]))
    pub = {(r["date"], r["material_id"]): r for r in rows("consumption_daily.json")}
    for k, (i, ret) in raw.items():
        p = pub[k]
        assert p["issue_261"] == i and p["return_262"] == ret and abs(p["net_consumption"] - (i - ret)) < 1e-6
    assert sum(i - r for i, r in raw.values()) == pytest.approx(38178070.0)
    # every day not in raw is zero
    for k, p in pub.items():
        if k not in raw:
            assert p["net_consumption"] == 0


def test_consumption_total_matches_manifest(manifest):
    tot = sum(r["net_consumption"] for r in rows("consumption_daily.json"))
    assert tot == pytest.approx(manifest["checks"]["consumption_net_total_published"])
    assert tot == pytest.approx(38178070.0)


def test_returns_present_so_netting_is_exercised():
    cd = rows("consumption_daily.json")
    assert any(r["return_262"] > 0 for r in cd)


def test_pr_shutdown_flag_and_link_mismatch_reported():
    pr = rows("purchase_requisitions.json")
    assert len(pr) == 1978 and {r["shutdown_flag_by_type"] for r in pr} <= {"Y", "N", "Partly"}
    unlinked = [r for r in pr if r["shutdown_flag_by_type"] == "Partly" and not r["shutdown_ref"]]
    mm = [r for r in rows("mismatches.json") if r["kind"].startswith("ZSPR PR")]
    assert len(unlinked) == 77 and mm and mm[0]["key"] == "77 lines"
    assert all(r["uom"] for r in pr)
