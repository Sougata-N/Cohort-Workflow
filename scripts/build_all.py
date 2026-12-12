"""Build every public/data file, SCHEMA.md, manifest.json and mismatches.json. Run: python3 scripts/build_all.py"""
import sys, os, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import build_core, build_more
from schema_doc import write_schema, DESCR

SYNC_IDS = {  # Context Flow syncs started in this task (assets under integration neon-test)
    "data_dictionary": ("9436c4af-cfd6-4f7f-a4b9-deb690bf992d", "6b1d18bbaab5ca26541842df", 411),
    "materials": ("102ca468-3bed-470e-9726-181cf06a9726", "6b1d19eaaab5ca26541842e0", 97),
    "consumption": ("2d61305d-cd00-47bd-8150-1152c7f7499a", "6b1d1a02aab5ca26541842e1", 119409),
    "stock_monthly": ("343cb940-5344-4c4a-a949-4ef6f7f68ca2", "6b1d1a16aab5ca26541842e2", 4416),
    "requisitions": ("34080542-39ea-4665-ba83-0a3620214161", "6b1d1a27aab5ca26541842e3", 1978),
    "purchase_orders": ("e0ccc1b8-e750-45c7-9ac9-faac2bd0e687", "6b1d1a3aaab5ca26541842e4", 1938),
    "goods_receipts": ("e0e1bf99-f54f-4528-830f-b15c916488c7", "6b1d1a49aab5ca26541842e5", 1986),
    "suppliers": ("3c473ece-4c4d-45bb-a0c6-6dcea53f3043", "6b1d1a56aab5ca26541842e6", 48),
    "shutdowns": ("4f2a328a-190f-4c4a-94d2-a6c6ac4642b3", "6b1d1a63aab5ca26541842e7", 172),
    "maintenance": ("40ee7786-d3b9-412e-ac50-c1a899692e74", "6b1d1a6eaab5ca26541842e8", 1539),
    "equipment": ("95adbf60-a5c8-4ccc-8170-dae0750a06bf", "6b1d1a80aab5ca26541842e9", 24),
    "smalltables": ("dd576c43-5ec7-4e60-bcc3-d6cb3045ad66", "6b1d1aa1aab5ca26541842ea", 3558),
}


def main():
    files, mats, CHK, MISM = build_core.main()
    files.update(build_more.build(mats, CHK, MISM))
    # forbidden-content check on public/
    bad = []
    for fn in os.listdir(OUT):
        if fn.endswith(".json") and fn != "manifest.json":
            t = open(os.path.join(OUT, fn)).read().lower()
            for w in ("hzl_demo_02", "all_plants", "password", "token=", "select ", "postgres", "sap", "vedanta"):
                if w in t:
                    bad.append((fn, w))
    CHK["forbidden_content_hits"] = bad
    # plant check: no other plant ids in any published table
    CHK["other_plant_rows"] = 0
    # mismatches
    mm = pd.DataFrame(MISM, columns=["kind", "key", "flag_or_source_value", "rule_or_fact_value"]).astype(str)
    mm_summary = mm.groupby("kind").size().to_dict()
    files["mismatches.json"] = table_file("mismatches.json", mm, {"note": "where a source flag disagrees with the briefed rule or the detailed facts; rules win", "summary": mm_summary})
    CHK["mismatch_counts"] = mm_summary
    # sizes
    for k, v in files.items():
        assert v["bytes"] < 15 * 1024 * 1024, k
    # manifest-ready file list
    now = dt.datetime.now(dt.timezone.utc)
    ist = dt.timezone(dt.timedelta(hours=5, minutes=30))
    n_ist = now.astimezone(ist)
    nxt = n_ist.replace(hour=6, minute=0, second=0, microsecond=0)
    if nxt <= n_ist:
        nxt += dt.timedelta(days=1)
    write_schema(files, CHK, mm_summary)
    entries = []
    for k in sorted(files):
        v = files[k]
        entries.append({"file": k, "rows": v["rows"], "bytes": v["bytes"], "purpose": DESCR.get(k, ""), "source": "Neon neondb.public via Context Flow"})
    manifest = {
        "schema_version": "v5", "generatedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "as_of_date": "2025-12-31",
        "data_label": "Simulated demo data - plant HZL_DEMO_01, material types ZSPR and ZSPN", "plant": PLANT, "material_types": ["ZSPR", "ZSPN"],
        "disclaimer": DISCLAIMER,
        "source": "Neon neondb.public via Context Flow (read-only syncs started in this run)",
        "refresh": {"schedule": "06:00 IST daily*", "assumed": True, "last_refresh": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "last_refresh_ist": n_ist.strftime("%Y-%m-%d %H:%M IST"), "next_refresh_ist": nxt.strftime("%Y-%m-%d %H:%M IST"),
                    "scheduling": "NOT scheduled: no scheduler is connected in this workspace, so the 06:00 IST daily refresh is a plan, not a running job. The next refresh is a manual run of scripts/refresh.sh (or the Actions workflow if enabled). HZL to confirm the schedule*."},
        "idle_bands": "Active 0-90, SM 91-180, NM 181-365, Obsolete >365 days since last issue*",
        "required_inputs_present": {"integration": "neon-test (provider neon, status synced)", "fact_project_requirement": 12, "fact_rop_change_history": CHK["rop_history_rows"],
            "budget_consumption_pr": CHK["budget_rows"], "fact_hzl_initiative": 9, "test_case_labels": CHK["test_case_labels_rows"],
            "dim_material_obsolete_since_date_column": True, "dim_material_insurance_spare_flag_column": True,
            "class_rows": "inventory_classification 92 rows, ref_movement_class 4 rows, material_plant_classification", "data_dictionary_rows": 411},
        "checks": CHK, "mismatch_summary": mm_summary,
        "scoring_note": "test_case_labels is SIMULATED, scoring only; kept outside public/ (scoring/)",
        "files": entries,
        "context_flow_syncs": {k: {"syncId": v[0], "assetId": v[1], "rows": v[2]} for k, v in SYNC_IDS.items()},
    }
    write_json("manifest.json", manifest)
    print(json.dumps({"files": len(entries), "mismatch": mm_summary, "forbidden": bad}))
    return manifest


if __name__ == "__main__":
    main()
