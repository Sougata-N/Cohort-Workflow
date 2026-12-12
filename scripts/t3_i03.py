"""Insight 3: SM / NM / obsolete value now, and obsolescence conversion (newly obsolete value) by fiscal year*."""
from t3_common import *
m = stock_lines()
bands = {}
for dim in ("ALL", "material_type", "material_group", "criticality", "storage_location_id"):
    g = m.assign(ALL="ALL").groupby([dim, "idle_band_rule"]).agg(materials=("material_id", "count"), value_inr=("inventory_value_inr", "sum")).reset_index()
    g.columns = ["key", "band", "materials", "value_inr"]; g.insert(0, "dimension", dim)
    bands[dim] = g
by_band = pd.concat(bands.values())
tot = m.inventory_value_inr.sum()
now = {b: float(m[m.idle_band_rule == b].inventory_value_inr.sum()) for b in ("ACTIVE", "SM", "NM", "OBSOLETE")}
now["gross_value_inr"] = float(tot)
now["share_pct"] = {b: now[b] / tot * 100 for b in ("ACTIVE", "SM", "NM", "OBSOLETE")}
# conversion: items that BECAME obsolete in each FY. Rule date = last issue + 366 d (equals master obsolete_since_date for all rows).
o = tbl("obsolete_since"); o["rule_date"] = pd.to_datetime(o.last_issue_date) + pd.Timedelta(days=366)
o["agrees_with_master_date"] = pd.to_datetime(o.obsolete_since_date) == o.rule_date
sm = tbl("stock_monthly"); sm["snapshot_date"] = pd.to_datetime(sm.snapshot_date)
mc = m.set_index("material_id").unit_cost_inr
rows = []
for _, r in o.iterrows():
    d = r.rule_date
    # stock at the month-end on or after the date it turned obsolete (capped at the last month-end)
    s = sm[(sm.material_id == r.material_id) & (sm.snapshot_date >= d)].sort_values("snapshot_date")
    s = s.iloc[0] if len(s) else sm[sm.material_id == r.material_id].sort_values("snapshot_date").iloc[-1]
    rows.append([r.material_id, r.uom, r.last_issue_date, d.strftime("%Y-%m-%d"), fy_of(d), s.snapshot_date.strftime("%Y-%m-%d"),
                 float(s.closing_qty), float(s.closing_qty * mc[r.material_id]), float(r.inventory_value_inr), r.agrees_with_master_date])
nw = pd.DataFrame(rows, columns=["material_id", "uom", "last_issue_date", "obsolete_since", "fy", "stock_date", "stock_qty_at_conversion",
                                 "value_at_conversion_inr", "value_now_inr", "agrees_with_master_date"])
gross = {}
for fy in ("FY2022-23", "FY2023-24", "FY2024-25"):
    ye = pd.Timestamp(f"{int(fy[2:6]) + 1}-03-31")
    s = sm[sm.snapshot_date == ye].merge(mc.rename("c"), left_on="material_id", right_index=True)
    gross[fy] = float((s.closing_qty * s.c).sum())
gross["FY2025-26"] = float(tot)
fyt = nw.groupby("fy").agg(newly_obsolete_items=("material_id", "count"), newly_obsolete_value_inr=("value_at_conversion_inr", "sum")).reset_index()
fyt["gross_value_year_end_inr"] = fyt.fy.map(gross)
fyt["conversion_pct_of_gross"] = fyt.newly_obsolete_value_inr / fyt.gross_value_year_end_inr * 100
fyt["partial_year"] = fyt.fy == "FY2025-26"
print(fyt.to_string(), now["share_pct"], (~nw.agrees_with_master_date).sum())
save(3, "SM / NM / obsolete value and obsolescence conversion by FY", "Rule",
     {"idle_bands": "Active 0-90, SM 91-180, NM 181-365, Obsolete >365 days since last issue (rule, not flag)", "value_now": now,
      "by_dimension": frame(by_band), "conversion_by_fy": frame(fyt), "conversion_items": frame(nw),
      "denominator_note": "conversion % = value of items that crossed >365 idle days in the FY (stock at the first month-end after crossing) / gross inventory value at that FY end; FY2025-26 is Apr-Dec only (partial)"},
     "Current SM/NM/obsolete value and newly obsolete value per FY.",
     ["Rule result. * Conversion basis (stock at crossing month-end, FY-end gross as denominator) is assumed; HZL to confirm.",
      "Obsolete-since dates are the master dates; they equal last issue + 366 days for every item."])
