"""T2 shared helpers: load T1 published tables and the Context Flow forecast downloads (raw/, git-ignored)."""
import json, os, numpy as np, pandas as pd
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(R, "public", "data")
PLANT = "HZL_DEMO_01"

def tbl(name):
    j = json.load(open(os.path.join(D, name + ".json")))
    return pd.DataFrame(j["rows"], columns=j["columns"])

def train():
    d = pd.read_csv(os.path.join(R, "raw", "train.csv"), parse_dates=["ds"])
    return d

def holdout():
    h = pd.read_csv(os.path.join(R, "raw", "holdout.csv"), parse_dates=["timestamp"])
    return h.rename(columns={"item_id": "series_id", "timestamp": "ds"})

def fcst():
    return pd.read_csv(os.path.join(R, "raw", "forecast.csv"), parse_dates=["ds"])

def wape(a, p):
    s = np.abs(a).sum()
    return float(np.abs(a - p).sum() / s) if s else None
