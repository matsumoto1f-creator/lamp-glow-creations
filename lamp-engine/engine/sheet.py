"""A call sheet as CSV: today's A and B leads not yet handed out, best first."""
import csv
import json

COLUMNS = ["tier", "name", "phone", "email", "city", "state", "industry", "reason", "signals", "first_found"]


def write(db, path):
    rows = db.execute(
        """select * from businesses where pushed_on is null and tier in ('A','B')
           order by tier, first_found, id"""
    ).fetchall()
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        for r in rows:
            w.writerow([
                r["tier"], r["name"], fmt_phone(r["phone"]), r["email"] or "", r["city"] or "",
                r["state"] or "", r["industry"] or "", r["reason"] or "",
                "; ".join(json.loads(r["signals"])), r["first_found"],
            ])
    return len(rows)


def fmt_phone(p):
    return f"({p[:3]}) {p[3:6]}-{p[6:]}" if p and len(p) == 10 else (p or "")
