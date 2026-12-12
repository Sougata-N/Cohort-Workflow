"""Insight 10: duplicate candidates within a material group by description text (ignoring case, word order, typos); 'Needs review'."""
import re, difflib, itertools
from t3_common import *
m = tbl("materials").set_index("material_id")


def norm(s):
    s = s.lower().replace("-", " ")
    s = re.sub(r"(\d)\s+(mm|kg|l|v|a|t)\b", r"\1\2", s)     # '307 MM' == '307MM'
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return sorted(s.split())


def score(a, b):
    ta, tb = norm(a), norm(b)
    na = [t for t in ta if any(ch.isdigit() for ch in t)]; nb = [t for t in tb if any(ch.isdigit() for ch in t)]
    if na != nb: return 0.0, "different size/spec tokens"
    wa, wb = [t for t in ta if t not in na], [t for t in tb if t not in nb]
    sa, sb = " ".join(wa), " ".join(wb)
    r = difflib.SequenceMatcher(None, sa, sb).ratio()
    return r, ("identical after case/order normalisation" if sorted(ta) == sorted(tb) else "similar words (typo/abbreviation)")


rows = []
for g, d in m.groupby("material_group"):
    for (i, a), (j, b) in itertools.combinations(d.material_description.items(), 2):
        s, why = score(a, b)
        if s >= 0.8:
            ra, rb = m.loc[i], m.loc[j]
            rows.append([g, i, a, j, b, round(s, 3), why, "Needs review", ra.uom == rb.uom, ra.available_qty, rb.available_qty,
                         ra.inventory_value_inr + rb.inventory_value_inr, ra.has_stock, rb.has_stock])
a = pd.DataFrame(rows, columns=["material_group", "material_a", "description_a", "material_b", "description_b", "score", "reason", "status", "same_uom",
                                "qty_a", "qty_b", "combined_value_inr", "a_has_stock", "b_has_stock"]).sort_values("score", ascending=False)
a["confidence"] = np.where(a.score >= 0.95, "High", "Medium")
print(len(a)); print(a[["material_a", "description_a", "material_b", "description_b", "score", "reason"]].to_string())
save(10, "Duplicate material candidates within a group (text match)", "Rule",
     {"method": "within one material group: lower-case, hyphens/spaces/word order ignored; size/spec tokens (digits) must match exactly; remaining words compared with a character similarity ratio; candidates >= 0.80, High >= 0.95*",
      "totals": {"pairs": len(a), "materials_involved": int(pd.concat([a.material_a, a.material_b]).nunique()), "combined_value_inr": float(a.combined_value_inr.sum())},
      "pairs": frame(a)},
     "Candidate duplicate pairs with similarity score; every pair is 'Needs review'.",
     ["Text-only; a human must confirm. Nothing is merged.", "* Threshold 0.80 / 0.95 assumed.", "Label scoring is a separate step; no labels were used here."])
