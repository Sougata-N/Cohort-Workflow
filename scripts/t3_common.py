"""T3a shared helpers. Source: published Neon-sourced files in public/data (via Context Flow). Read-only on inputs."""
import json, os, math, datetime as dt
import pandas as pd, numpy as np
from common import ROOT, OUT, ASOF, DISCLAIMER, clean

OUTF = os.path.join(OUT, "insights.json")
ASOF_D = ASOF.date()


def tbl(name):
    d = json.load(open(os.path.join(OUT, name + ".json")))
    return pd.DataFrame(d["rows"], columns=d["columns"])


def stock_lines():
    m = tbl("materials")
    return m[m.in_totals].copy()


def fy_of(ts):
    ts = pd.Timestamp(ts)
    y = ts.year - 1 if ts.month <= 3 else ts.year
    return f"FY{y}-{str(y + 1)[2:]}"


def cum_forecast(col="adjusted_qty"):
    """material -> Series of cumulative forecast qty by date (2026), from forecast.json (moving items only)."""
    f = tbl("forecast")
    f["ds"] = pd.to_datetime(f["ds"])
    return {k: g.set_index("ds")[col].clip(lower=0).cumsum() for k, g in f.groupby("material_id")}


def jclean(o):
    if isinstance(o, dict):
        return {k: jclean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [jclean(v) for v in o]
    return clean(o)


def frame(df, cols=None):
    cols = cols or list(df.columns)
    return {"columns": cols, "rows": [[clean(x) for x in r] for r in df[cols].itertuples(index=False, name=None)]}


def save(key, title, kind, body, summary, notes=()):
    """Merge one insight into public/data/insights.json (kind: Rule | Prediction | Rule + Prediction)."""
    doc = json.load(open(OUTF)) if os.path.exists(OUTF) else {
        "schema": "insights v1", "plant": "HZL_DEMO_01", "material_types": ["ZSPR", "ZSPN"], "as_of": "2025-12-31",
        "source": "Neon neondb.public via Context Flow (published T1/T2 files)", "label": "SIMULATED DEMO DATA",
        "disclaimer": DISCLAIMER, "insights": {}, "deferred": {}}
    doc["generatedAt"] = dt.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    doc["insights"][str(key)] = jclean({"id": key, "title": title, "kind": kind, "summary": summary,
                                        "notes": list(notes), **body})
    with open(OUTF, "w") as f:
        json.dump(doc, f, separators=(",", ":"), allow_nan=False)
    print("saved insight", key, os.path.getsize(OUTF), "bytes")
