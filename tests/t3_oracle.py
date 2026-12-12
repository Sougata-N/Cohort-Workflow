"""Reference implementations of the briefed T3 rules, written from the brief, not from any T3 script.
The T3 outputs are checked against these."""
import math
import datetime as dt


def idle_band(days):
    return "ACTIVE" if days <= 90 else "SM" if days <= 180 else "NM" if days <= 365 else "OBSOLETE"


def is_overstock(available, max_stock):
    return available > 1.5 * max_stock


def excess_qty(available, max_stock):
    """Excess = above max, and only when overstock (> 1.5x max)."""
    return max(0.0, available - max_stock) if is_overstock(available, max_stock) else 0.0


def doh_over_180(doh):
    return doh is not None and doh > 180


def pr_qty(position, max_stock, moq, multiple):
    """Order up to max, at least MOQ, rounded up to the order multiple. 0 when already at/above max."""
    need = max_stock - position
    if need <= 0:
        return 0
    q = max(need, moq or 0)
    m = multiple or 1
    return math.ceil(q / m - 1e-12) * m


def raise_now(pr_date, asof):
    """(flag, days_overdue). On or before the as-of date the PR is due now."""
    if pr_date <= asof:
        return True, (asof - pr_date).days
    return False, 0


def mrp_class(active_months_of_12, band):
    return "Eligible" if active_months_of_12 >= 9 and band == "ACTIVE" else "Manual"


def rop_flag(old, new):
    """>10% change flags; exactly 10% does not."""
    if not old:
        return False
    return abs(new - old) / old * 100 > 10 + 1e-9


def kpi_baseline(month_end_values, fy_of_period, fy_values):
    """KPIs 1-3 baseline = lowest month-end value of the prior fiscal year."""
    prior = fy_values.get(fy_prev(fy_of_period))
    return min(prior) if prior else None


def fy_prev(fy):
    a = int(fy[2:6])
    return f"FY{a-1}-{str(a)[2:]}"


def fy_of(d):
    y = d.year - 1 if d.month <= 3 else d.year
    return f"FY{y}-{str(y+1)[2:]}"


def nom_slab(days):
    """NOM days cut -> payout % of the base. <=1 0; >1-2 10; >2-3 15; >3-4 20; >4-7 25; >7 35."""
    if days <= 1:
        return 0
    if days <= 2:
        return 10
    if days <= 3:
        return 15
    if days <= 4:
        return 20
    if days <= 7:
        return 25
    return 35


def smi_band(pct):
    """SMI % change vs prior qtr end -> (incentive rate, penalty rate); None when undefined (>30)."""
    p = abs(pct)
    if p <= 5:
        return (0, 1)
    if p <= 10:
        return (0, 2)
    if p <= 20:
        return (0, 5)
    if p <= 25:
        return (5, 5)
    if p <= 30:
        return (8, 5)
    return None


def smi_amount_cr(value_cr, pct_change):
    """Incentive on a fall, penalty on a rise. Cr x 8% x rate (rate in %)."""
    b = smi_band(pct_change)
    if b is None:
        return None
    inc, pen = b
    rate = inc if pct_change < 0 else pen
    return value_cr * 0.08 * rate / 100 * (1 if pct_change < 0 else -1)


def nom_incentive(days_cut, avg_value, avg_doh):
    return days_cut * (avg_value / avg_doh) * 0.08 * nom_slab(days_cut) / 100


def holding_saving(current_qty, advised_qty, unit_cost, rate=0.08):
    return max(0.0, current_qty - advised_qty) * unit_cost * rate
