"""Does a business fit a merchant cash advance, and how strongly?

Plain rules from config.json, no guessing: a business either passes the fit checks or gets tier X
(not to be called) with the reason. Those that pass get points from what was seen about them and
land in A, B or C. Every lead carries one sentence saying why.
"""
import json
from datetime import date


def months_between(start_iso, today):
    y, m, d = (int(x) for x in start_iso.split("-"))
    months = (today.year - y) * 12 + (today.month - m)
    return months - (1 if today.day < d else 0)


def judge(row, cfg, suppressed, today=None):
    """Returns (tier, reason) for one stored business."""
    today = today or date.today()
    rules = cfg["fit"]
    name = row["name"]

    if suppressed:
        return "X", f"{name} is on the do-not-contact list."
    if not row["phone"]:
        return "X", f"No phone number for {name}."
    states = rules.get("states") or []
    if states and row["state"] not in states:
        return "X", f"{row['state'] or 'Unknown state'} is outside the states Lamp funds."
    industry = (row["industry"] or "").lower()
    for word in rules.get("excluded_industries", []):
        if word.lower() in industry:
            return "X", f"Industry '{row['industry']}' is on the excluded list."
    months = months_between(row["started_on"], today) if row["started_on"] else None
    min_months = int(rules.get("min_months_in_business", 0))
    if months is not None and months < min_months:
        return "X", f"In business {max(months, 0)} months; the minimum is {min_months}."
    min_rev = int(rules.get("min_monthly_revenue", 0))
    if row["monthly_revenue"] is not None and row["monthly_revenue"] < min_rev:
        return "X", f"About ${row['monthly_revenue']:,} a month; the minimum is ${min_rev:,}."

    points, why = 0, []
    weights = cfg["score"]["signal_points"]
    for sig in json.loads(row["signals"]):
        p = int(weights.get(sig, 0))
        if p:
            points += p
            why.append(sig.replace("_", " "))
    if months is not None and months >= 2 * max(min_months, 1):
        points += 1
        why.append(f"{months // 12} years in business" if months >= 24 else f"{months} months in business")
    if row["monthly_revenue"] is not None:
        points += 1
        why.append(f"about ${row['monthly_revenue']:,} a month")
    if row["email"]:
        points += 1
        why.append("has an email")

    tiers = cfg["score"]["tiers"]
    tier = "A" if points >= int(tiers["A"]) else "B" if points >= int(tiers["B"]) else "C"
    detail = ", ".join(why) if why else "fits the basic checks only"
    return tier, f"Tier {tier}: {detail}."


def score_all(db, cfg, today=None):
    """Scores every stored business not yet handed to a rep. Returns counts per tier."""
    from .store import is_suppressed
    counts = {"A": 0, "B": 0, "C": 0, "X": 0}
    rows = db.execute("select * from businesses where pushed_on is null").fetchall()
    for row in rows:
        tier, reason = judge(row, cfg, is_suppressed(db, row), today)
        db.execute("update businesses set tier = ?, reason = ? where id = ?", (tier, reason, row["id"]))
        counts[tier] += 1
    return counts
