"""Plant / material-type filter, source-system names, credentials, scoring labels."""
import os, re, json
from conftest import DATA, ROOT, load, rows

PLANT = "HZL_DEMO_01"
TYPES = {"ZSPR", "ZSPN"}


def test_manifest_scope(manifest):
    assert manifest["plant"] == PLANT
    assert set(manifest["material_types"]) == TYPES
    assert manifest["schema_version"] == "v5"


def test_every_listed_file_exists_with_matching_rows(manifest):
    # 30 T1 files + 6 T2 forecast files
    assert len(manifest["files"]) == 36
    for e in manifest["files"]:
        j = load(e["file"])
        if "rows" in j:
            assert len(j["rows"]) == e["rows"], e["file"]
            if "columns" in j:
                assert all(len(r) == len(j["columns"]) for r in j["rows"]), e["file"]


def test_only_zspr_zspn_materials(materials):
    assert {m["material_type"] for m in materials} == TYPES


def test_material_type_everywhere_in_scope():
    for f in ("warehouse_stock.json", "budgets.json", "plan_vs_actual.json"):
        assert {r["material_type"] for r in rows(f)} <= TYPES, f
    ids = {m["material_id"] for m in rows("materials.json")}
    for f in ("purchase_requisitions.json", "purchase_orders.json", "goods_receipts.json",
              "stock_monthly.json", "consumption_daily.json", "open_pos.json", "maintenance.json"):
        used = {r["material_id"] for r in rows(f) if r.get("material_id")}
        assert used <= ids, (f, sorted(used - ids)[:5])


def test_single_plant_everywhere():
    assert load("dims.json")["plant"]["plant_id"] == PLANT
    for fn in os.listdir(DATA):
        if not fn.endswith(".json"):
            continue
        j = load(fn)
        cols = j.get("columns") if isinstance(j, dict) else None
        for k in ("plant_id", "plant"):
            if cols and k in cols:
                i = cols.index(k)
                assert all(r[i] == PLANT for r in j["rows"]), fn


def test_no_other_plant_or_all_plants_rows():
    for fn in os.listdir(DATA):
        if fn in ("SCHEMA.md", "manifest.json"):
            continue
        t = open(os.path.join(DATA, fn)).read().lower()
        assert "hzl_demo_02" not in t, fn
        assert "all_plants" not in t, fn


def test_no_source_system_names():
    pat = re.compile(r"\b(sap|oracle|maximo|erp|s/4hana|hana|ecc)\b", re.I)
    for fn in os.listdir(DATA):
        t = open(os.path.join(DATA, fn)).read()
        assert not pat.search(t), (fn, pat.search(t).group(0))


def test_no_credentials_or_secrets():
    pat = re.compile(r"(password|passwd|secret|api[_-]?key|bearer\s+[a-z0-9]|token\s*=|postgres(ql)?://|aws_secret|BEGIN (RSA )?PRIVATE KEY|sk-[A-Za-z0-9]{16,})", re.I)
    email = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}")
    for fn in os.listdir(DATA):
        t = open(os.path.join(DATA, fn)).read()
        m = pat.search(t)
        assert not m, (fn, m.group(0))
        assert not email.search(t), (fn, "e-mail address")


def test_no_sql_text_served():
    for fn in os.listdir(DATA):
        assert not re.search(r"\bselect\s+.+\s+from\b", open(os.path.join(DATA, fn)).read(), re.I | re.S), fn


def test_labels_not_served():
    assert not os.path.exists(os.path.join(DATA, "test_case_labels.json"))
    assert os.path.exists(os.path.join(ROOT, "scoring", "test_case_labels.json"))


def test_labels_marked_simulated(manifest):
    assert "SIMULATED" in manifest["scoring_note"].upper()


def test_data_label_and_disclaimer(manifest):
    assert "Simulated" in manifest["data_label"]
    assert "Simulated - not connected" in manifest["disclaimer"]


def test_only_neon_and_context_flow_named_as_source(manifest):
    assert manifest["source"].startswith("Neon neondb.public via Context Flow")
    for e in manifest["files"]:
        # T2 files add the forecast experiment (Context Flow) and the scripts that post-process it; no other system is named
        assert e["source"].startswith("Neon neondb.public via Context Flow")


def test_refresh_metadata_honest(manifest):
    r = manifest["refresh"]
    assert r["schedule"].startswith("06:00 IST") and r["assumed"] is True
    assert r["last_refresh"] and "06:00 IST" in r["next_refresh_ist"]
    assert "NOT scheduled" in r["scheduling"]


def test_required_inputs_present(manifest):
    ri = manifest["required_inputs_present"]
    for k in ("fact_project_requirement", "fact_rop_change_history", "budget_consumption_pr",
              "fact_hzl_initiative", "test_case_labels"):
        assert ri[k] > 0, k
    assert ri["dim_material_obsolete_since_date_column"] and ri["dim_material_insurance_spare_flag_column"]


def test_uom_on_quantity_rows():
    for fn in os.listdir(DATA):
        if not fn.endswith(".json") or fn in ("inventory_summary.json", "manifest.json"):
            continue
        j = load(fn)
        c = j.get("columns") if isinstance(j, dict) else None
        if c and any("qty" in x for x in c) and fn != "shutdown_materials.json":
            assert "uom" in c, fn
