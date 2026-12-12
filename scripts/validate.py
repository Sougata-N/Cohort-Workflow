"""Validate public/data: files parse, row counts match the manifest, totals reconcile, nothing forbidden is served."""
import json, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(R, "public", "data")
errs = []
man = json.load(open(os.path.join(D, "manifest.json")))
for e in man["files"]:
    p = os.path.join(D, e["file"])
    if not os.path.exists(p): errs.append(f"missing {e['file']}"); continue
    j = json.load(open(p))
    n = len(j["rows"]) if "rows" in j else None
    if n is not None and n != e["rows"]: errs.append(f"rows {e['file']} {n}!={e['rows']}")
    if os.path.getsize(p) > 15 * 1024 * 1024: errs.append(f"too big {e['file']}")
    if "columns" in j:
        w = len(j["columns"])
        if any(len(r) != w for r in j["rows"]): errs.append(f"ragged {e['file']}")
        if "uom" not in j["columns"] and any("qty" in c or c in ("issue_261", "return_262", "net_consumption") for c in j["columns"]) and e["file"] not in ("inventory_summary.json",):
            errs.append(f"qty without uom {e['file']}")
        for k in ("plant_id", "plant"):
            if k in j["columns"]:
                i = j["columns"].index(k)
                if any(r[i] != "HZL_DEMO_01" for r in j["rows"]): errs.append(f"other plant in {e['file']}")
m = json.load(open(os.path.join(D, "materials.json"))); c = m["columns"]
i = {k: c.index(k) for k in ("has_stock", "in_totals", "inventory_value_inr", "material_type")}
tot = sum(r[i["inventory_value_inr"]] or 0 for r in m["rows"] if r[i["in_totals"]])
if abs(tot - man["checks"]["inventory_value_inr_total"]) > 1: errs.append("inventory value mismatch")
if any(r[i["material_type"]] not in ("ZSPR", "ZSPN") for r in m["rows"]): errs.append("material type out of scope")
s = json.load(open(os.path.join(D, "inventory_summary.json")))
sv = sum(r[5] for r in s["rows"] if r[0] == "total")
if abs(sv - tot) > 1: errs.append("summary total mismatch")
cd = json.load(open(os.path.join(D, "consumption_daily.json")))
if abs(sum(r[5] for r in cd["rows"]) - man["checks"]["consumption_net_total_raw"]) > 0.5: errs.append("consumption net mismatch")
for fn in os.listdir(D):
    if fn.endswith((".json", ".md")):
        t = open(os.path.join(D, fn)).read().lower()
        for w in ("hzl_demo_02", "all_plants", "password", "token=", "postgres://", "select ", " erp"):
            if w in t and fn != "SCHEMA.md": errs.append(f"forbidden '{w}' in {fn}")
if os.path.exists(os.path.join(D, "test_case_labels.json")): errs.append("labels under public/")
print(json.dumps({"ok": not errs, "files": len(man["files"]), "errors": errs}))
sys.exit(1 if errs else 0)
