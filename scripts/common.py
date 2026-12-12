"""Shared helpers for the T1 data build. Source: Neon neondb.public via Context Flow (raw/ downloads, git-ignored)."""
import json, os, math
import pandas as pd
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
OUT = os.path.join(ROOT, "public", "data")
SCORING = os.path.join(ROOT, "scoring")
PLANT = "HZL_DEMO_01"
ASOF = pd.Timestamp("2025-12-31")
DISCLAIMER = ("Working demo on simulated data. Not actual company performance and not a claim of realised savings. "
              "Push, mail and HZL environment features are \"Simulated - not connected\".")


def raw(name):
    return pd.read_csv(os.path.join(RAW, name + ".csv"), low_memory=False)


def small(kind):
    d = raw("smalltables")
    return pd.DataFrame([json.loads(x) for x in d[d.kind == kind].payload])


def clean(v):
    if v is None:
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        if math.isnan(v) or math.isinf(v):
            return None
        f = round(float(v), 4)
        return int(f) if f == int(f) and abs(f) < 1e15 else f
    if isinstance(v, (pd.Timestamp,)):
        return None if pd.isna(v) else v.strftime("%Y-%m-%d")
    if isinstance(v, (np.bool_, bool)):
        return bool(v)
    if v is pd.NaT:
        return None
    return v


def records(df, cols=None):
    cols = cols or list(df.columns)
    out = []
    for row in df[cols].itertuples(index=False, name=None):
        out.append([clean(x) for x in row])
    return cols, out


def write_json(name, obj):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name)
    with open(p, "w") as f:
        json.dump(obj, f, separators=(",", ":"), allow_nan=False)
    return os.path.getsize(p)


def table_file(name, df, meta, cols=None):
    """Columnar table file: {meta..., columns:[...], rows:[[...]]}. Returns manifest entry."""
    cols, rows = records(df, cols)
    obj = dict(meta)
    obj.update({"columns": cols, "rows": rows})
    size = write_json(name, obj)
    return {"file": name, "rows": len(rows), "bytes": size, "columns": cols, "types": {c: str(df[c].dtype) for c in cols}}


def fy(ts):
    """Fiscal year label, FY runs Apr-Mar: Apr-2024 .. Mar-2025 = FY2024-25."""
    if pd.isna(ts):
        return None
    y = ts.year if ts.month >= 4 else ts.year - 1
    return f"FY{y}-{str(y + 1)[2:]}"


def fy_half(ts):
    if pd.isna(ts):
        return None
    return fy(ts) + (" H1 (Apr-Sep)" if 4 <= ts.month <= 9 else " H2 (Oct-Mar)")


def band(days):
    """Idle bands: Active 0-90, SM 91-180, NM 181-365, Obsolete >365."""
    if days is None or pd.isna(days):
        return "NO_MOVEMENT"
    return "ACTIVE" if days <= 90 else "SM" if days <= 180 else "NM" if days <= 365 else "OBSOLETE"
