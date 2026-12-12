"""Helpers for the T2 forecast checks: published files as DataFrames, independent re-implementations of the documented rules."""
import functools, json, os
import numpy as np
import pandas as pd
from conftest import DATA, ROOT

HORIZONS = ["2026-03-31", "2026-06-30", "2026-12-31"]
CAP = (0.5, 2.0)
THRESHOLD = 0.20
Z = 1.65


@functools.lru_cache(maxsize=None)
def frame(name):
    with open(os.path.join(DATA, name + ".json")) as f:
        j = json.load(f)
    return pd.DataFrame(j["rows"], columns=j["columns"])


@functools.lru_cache(maxsize=None)
def meta(name):
    with open(os.path.join(DATA, name + ".json")) as f:
        j = json.load(f)
    return {k: v for k, v in j.items() if k not in ("rows",)}


@functools.lru_cache(maxsize=None)
def daily():
    """Net consumption pivot (date x material), the published 261-262 series."""
    c = frame("consumption_daily").copy()
    c["date"] = pd.to_datetime(c["date"])
    return c.pivot(index="date", columns="material_id", values="net_consumption")


def correction_rule(orig, actual):
    """Documented rule: deviation = (orig-actual)/actual; > 20% (abs) -> next month x clip(actual/orig, 0.5, 2.0)."""
    if not actual or orig is None or orig <= 0:
        return False, 1.0, None
    dev = (orig - actual) / actual
    if abs(dev) > THRESHOLD:
        return True, float(np.clip(actual / orig, *CAP)), dev
    return False, 1.0, dev


def report_text():
    with open(os.path.join(ROOT, "docs", "REPORT.md")) as f:
        return f.read()
