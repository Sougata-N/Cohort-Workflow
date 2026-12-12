"""Insight 12: opportunity = excess + SM/NM/obsolete value, each item counted once; INR, % of gross vs 10% target; 3/6/12m inventory, WC released."""
from t3_common import *
m = stock_lines().copy()
TARGET_PCT = 10.0; SCHEDULE = {"3": 0.25, "6": 0.50, "12": 1.00}; HOLD = 0.08
m["idle_value"] = np.where(m.idle_band_rule.isin(["SM", "NM", "OBSOLETE"]), m.inventory_value_inr, 0.0)
m["excess_value"] = np.where(m.status_rule == "OVERSTOCK", (m.available_qty - m.max_stock_plant) * m.unit_cost_inr, 0.0)
# once: an idle item counts its whole value; its excess is already inside, so excess only adds for non-idle overstock items
m["opportunity_inr"] = np.where(m.idle_value > 0, m.idle_value, m.excess_value)
m["source"] = np.where(m.idle_value > 0, "idle (" + m.idle_band_rule + ")", np.where(m.excess_value > 0, "excess (overstock)", ""))
m["double_count_avoided_inr"] = np.where((m.idle_value > 0) & (m.excess_value > 0), m.excess_value, 0.0)
gross = float(m.inventory_value_inr.sum()); opp = float(m.opportunity_inr.sum())
tot = {"gross_inventory_value_inr": gross, "excess_value_inr": float(m.excess_value.sum()), "idle_value_inr": float(m.idle_value.sum()),
       "double_count_avoided_inr": float(m.double_count_avoided_inr.sum()), "opportunity_inr": opp, "opportunity_pct_of_gross": opp / gross * 100,
       "target_pct": TARGET_PCT, "target_value_inr": gross * TARGET_PCT / 100, "gap_to_target_inr": opp - gross * TARGET_PCT / 100,
       "meets_target_potential": opp / gross * 100 >= TARGET_PCT}
tot["check_once"] = abs(tot["opportunity_inr"] - (tot["excess_value_inr"] + tot["idle_value_inr"] - tot["double_count_avoided_inr"])) < 1
hor = []
for h, s in SCHEDULE.items():
    rel = opp * s
    hor.append([int(h), s, rel, gross - rel, (gross - rel) / gross * 100 - 100, rel, rel * HOLD * int(h) / 12])
hor = pd.DataFrame(hor, columns=["months", "share_realised", "released_value_inr", "inventory_value_inr_after", "gross_change_pct", "working_capital_released_inr", "holding_cost_avoided_inr_cumulative"])
by = m[m.opportunity_inr > 0].groupby("source").agg(items=("material_id", "count"), value_inr=("opportunity_inr", "sum")).reset_index()
print(tot, hor.to_string(), by.to_string())
items = m[m.opportunity_inr > 0][["material_id", "uom", "material_group", "criticality", "idle_band_rule", "status_rule", "available_qty", "inventory_value_inr", "excess_value", "idle_value", "opportunity_inr", "source"]]
save(12, "Opportunity: excess + SM/NM/obsolete value, counted once, vs 10% target", "Rule + Prediction",
     {"editable_parameters": {"target_pct_of_gross": TARGET_PCT, "realisation_share_by_months": SCHEDULE, "holding_rate_per_year": HOLD,
                              "how_to_edit": "the dashboard recomputes: target_value = gross x target_pct; released(h) = opportunity x share(h)"},
      "totals": tot, "by_source": frame(by), "horizons": frame(hor), "items": frame(items),
      "caveats": "opportunity is a ceiling on what could be released, before any redeployment, resale or write-off decisions"},
     "Total opportunity in INR and % of gross inventory vs the 10% target; inventory and working capital released at 3/6/12 months.",
     ["Opportunity value is Rule-based; the 3/6/12 month release schedule (25/50/100%) is an assumption*, editable; HZL to confirm.",
      "Illustrative only; no realised savings are claimed (simulated data).", "Idle items count their full value; their excess is not added again."])
