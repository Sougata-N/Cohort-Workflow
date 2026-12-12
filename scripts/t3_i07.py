"""Insight 7: alerts register (severity, owner, action, Rule/Prediction), built from insights 1-5 already saved."""
from t3_common import *
doc = json.load(open(OUTF))["insights"]
T = lambda k, key="materials": pd.DataFrame(doc[str(k)][key]["rows"], columns=doc[str(k)][key]["columns"])
m = stock_lines().set_index("material_id")
A = []
add = lambda mid, typ, sev, kind, owner, action, why, val=None: A.append([mid, typ, sev, kind, owner, action, why, val])
i2 = T(2)
for _, r in i2.iterrows():
    v = float(r.inventory_value_inr)
    if r.rule_status == "CRITICAL_SHORTAGE": add(r.material_id, "Critical shortage", "Critical", "Rule", "Stores planner", "Raise PR / expedite now", f"VITAL item below safety stock ({r.available_qty:.0f} < {r.safety_stock_plant:.0f})", r.shortfall_value_inr)
    elif r.rule_status == "UNDERSTOCK": add(r.material_id, "Understock", "High" if r.criticality != "DESIRABLE" else "Medium", "Rule", "Stores planner", "Review PR / expedite open PO", f"Below safety stock ({r.available_qty:.0f} < {r.safety_stock_plant:.0f})", r.shortfall_value_inr)
    elif r.rule_status == "OVERSTOCK": add(r.material_id, "Overstock", "Medium", "Rule", "Inventory controller", "Stop buying; review redistribution/return", f"Above 1.5 x max; excess {r.rule_excess_qty:.0f} {r.uom}", r.rule_excess_value_inr)
for _, r in m[m.idle_band_rule.isin(["SM", "NM", "OBSOLETE"])].iterrows():
    sev = {"SM": "Low", "NM": "Medium", "OBSOLETE": "High"}[r.idle_band_rule]
    add(r.name, {"SM": "Slow moving", "NM": "Non moving", "OBSOLETE": "Obsolete"}[r.idle_band_rule], sev, "Rule", "Inventory controller", "Review for redeployment / disposal", f"{r.idle_days} idle days", r.inventory_value_inr)
for _, r in T(4, "forward_from_2025-12-31").query("horizon_months == 12 and predicted_non_active").iterrows():
    add(r.material_id, "Predicted SM/NM", "High" if r.risk == "High" else "Medium", "Prediction", "Inventory controller", "Hold new PRs; verify demand", f"Decline ratio {r.decline_ratio}, risk {r.risk_p:.2f}", r.value_at_risk_inr)
req = tbl("requirement_forecast"); req = req[req.horizon_label == "31 Dec 2026"]
for _, r in req[req.net_requirement_qty > 0].iterrows():
    add(r.material_id, "Forecast shortage", "High" if m.loc[r.material_id, "criticality"] != "DESIRABLE" else "Medium", "Prediction", "Stores planner", "Plan PR for net requirement", f"Net requirement to 31 Dec 2026 {r.net_requirement_qty:.0f}", r.net_requirement_inr)
i1 = T(1)
fe = i1[(i1.month_end == "2026-03-31")]
for _, r in fe.iterrows():
    mx = m.loc[r.material_id, "max_stock_plant"]
    if r.projected_qty > 1.5 * mx: add(r.material_id, "Forecast excess", "Medium", "Prediction", "Inventory controller", "Defer/cancel inbound", f"Projected {r.projected_qty:.0f} at 31 Mar 2026 > 1.5 x max {mx:.0f}", (r.projected_qty - mx) * m.loc[r.material_id, "unit_cost_inr"])
for _, r in T(5).iterrows():
    if r.flag == "Raise now": add(r.material_id, "PR timing", "High" if r.days_overdue > 0 else "Medium", "Rule", "Stores planner", "Raise now", f"Position {r.position_qty:.0f} <= ROP {r.reorder_point_qty:.0f}; {r.days_overdue} d overdue", r.pr_value_inr)
    elif r.flag == "Scheduled": add(r.material_id, "PR timing", "Low", "Prediction", "Stores planner", f"Raise PR by {r.rop_hit_date}", "Forecast position reaches ROP", r.pr_value_inr)
po = tbl("open_pos"); mp = m.unit_cost_inr
for _, r in po[po.overdue_at_asof].iterrows(): add(r.material_id, "Overdue PO", "High", "Rule", "Buyer", "Expedite with supplier", f"{r.po_number} promised {r.promised_delivery_date}, open {r.open_qty:.0f}", r.pipeline_value_inr)
pr = tbl("purchase_requisitions")
op = pr[(pr.status == "APPROVED")].merge(tbl("purchase_orders")[["pr_number", "pr_item"]], on=["pr_number", "pr_item"], how="left", indicator=True).query("_merge == 'left_only'")
for _, r in op.iterrows(): add(r.material_id, "Overdue PR", "High", "Rule", "Buyer", "Convert PR to PO", f"{r.pr_number} approved, no PO, required {r.required_date}", r.value_inr)
ov = i2[i2.rule_status == "OVERSTOCK"].material_id
for _, r in po[po.material_id.isin(ov)].iterrows(): add(r.material_id, "Excess on order", "High", "Rule", "Buyer", "Defer / cancel open PO", f"{r.po_number} open {r.open_qty:.0f} on an overstocked item", r.pipeline_value_inr)
a = pd.DataFrame(A, columns=["material_id", "alert_type", "severity", "basis", "owner", "action", "reason", "value_inr"]).drop_duplicates(["material_id", "alert_type", "reason"])
a["uom"] = a.material_id.map(m.uom); a["as_of"] = "2025-12-31"
print(len(a), a.alert_type.value_counts().to_dict(), a.severity.value_counts().to_dict(), "unapproved/no-PO PRs:", len(op))
save(7, "Alerts register (severity, owner, action, Rule/Prediction)", "Rule + Prediction",
     {"totals": {"by_type": a.alert_type.value_counts().to_dict(), "by_severity": a.severity.value_counts().to_dict(), "by_basis": a.basis.value_counts().to_dict()},
      "owners": "role names (Stores planner, Inventory controller, Buyer) are assumed*; no person is named", "alerts": frame(a)},
     "One row per alert with severity, owner role, action and whether it is a rule or a prediction.",
     ["* Severity mapping and owner roles are assumed; HZL to confirm.", "Overdue PR = approved PR with no PO; the cancelled PRs are excluded.", "Notification delivery is Simulated - not connected."])
