"""Insight 2: understock, critical shortage, overstock, DOH>180 (rules recomputed; source flags compared)."""
from t3_common import *
m = stock_lines()


def status(r):
    if r.available_qty < r.safety_stock_plant:
        return "CRITICAL_SHORTAGE" if r.criticality == "VITAL" else "UNDERSTOCK"
    if r.available_qty > 1.5 * r.max_stock_plant:
        return "OVERSTOCK"
    return "NORMAL"


m["rule_status"] = m.apply(status, axis=1)
m["rule_excess_qty"] = np.where(m.rule_status == "OVERSTOCK", m.available_qty - m.max_stock_plant, 0.0)
m["rule_excess_value_inr"] = m.rule_excess_qty * m.unit_cost_inr
m["doh_rule"] = np.where(m.avg_daily_demand_2025_plant > 0, m.available_qty / m.avg_daily_demand_2025_plant, np.nan)
m["doh_gt_180"] = m.doh_rule > 180
m["no_demand_2025"] = m.avg_daily_demand_2025_plant.fillna(0) <= 0
m["shortfall_qty"] = (m.safety_stock_plant - m.available_qty).clip(lower=0)
m["shortfall_value_inr"] = m.shortfall_qty * m.unit_cost_inr
m["mismatch_vs_source_flag"] = m.rule_status != m.inventory_status_flag
sel = m[(m.rule_status != "NORMAL") | m.doh_gt_180 | m.no_demand_2025]
cols = ["material_id", "material_description", "material_type", "material_group", "criticality", "uom", "available_qty",
        "safety_stock_plant", "reorder_point_plant", "max_stock_plant", "unit_cost_inr", "inventory_value_inr", "rule_status",
        "inventory_status_flag", "mismatch_vs_source_flag", "shortfall_qty", "shortfall_value_inr", "rule_excess_qty",
        "rule_excess_value_inr", "doh_rule", "doh_gt_180", "no_demand_2025", "status_reason"]
cnt = m.rule_status.value_counts().to_dict()
tot = {"understock_count": cnt.get("UNDERSTOCK", 0), "critical_shortage_count": cnt.get("CRITICAL_SHORTAGE", 0),
       "overstock_count": cnt.get("OVERSTOCK", 0), "doh_gt_180_count": int(m.doh_gt_180.sum()),
       "no_demand_count": int(m.no_demand_2025.sum()), "stock_lines": len(m),
       "shortfall_value_inr": float(m.shortfall_value_inr.sum()), "excess_value_inr": float(m.rule_excess_value_inr.sum()),
       "excess_value_by_uom": {u: float(g.rule_excess_value_inr.sum()) for u, g in m.groupby("uom")},
       "doh_gt_180_value_inr": float(m[m.doh_gt_180].inventory_value_inr.sum())}
mism = m[m.mismatch_vs_source_flag][["material_id", "inventory_status_flag", "rule_status"]]
print(tot, mism.values.tolist())
ref = tbl("inventory_summary"); ref = ref[ref.dimension == "total"]
tot["excess_value_tie_to_inventory_summary_inr"] = float(ref.excess_value_inr.sum())
tot["excess_value_ties"] = bool(abs(tot["excess_value_inr"] - ref.excess_value_inr.sum()) < 1)
save(2, "Understock, critical shortage, overstock, DOH > 180", "Rule",
     {"rules": ["understock: available < safety stock; critical shortage = understock on a VITAL item",
                "overstock: available > 1.5 x max stock; excess = available - max, overstock items only",
                "DOH = available / 2025 average daily net demand; DOH > 180 flagged; items with no 2025 demand listed separately (DOH not available)"],
      "totals": tot, "mismatches_vs_source_flag": frame(mism), "materials": frame(sel, cols)},
     "Rule-based status per stock line at 2025-12-31; source flag mismatches listed (rules win).",
     ["Rule result. Safety stock / max are plant-level parameters from Neon.", "Quantities are never added across units; INR is."])
