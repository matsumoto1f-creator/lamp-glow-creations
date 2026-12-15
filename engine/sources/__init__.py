"""Lead sources. Each turns rows from somewhere into records with the same fields:

source, source_key, name, phone, email, city, state, industry, started_on (YYYY-MM-DD),
monthly_revenue (whole dollars), signals (a list of words such as "ucc_filing").

Each source in config.json names a "type" (csv or open_data), a "source" label, the "signal" its
rows carry, and a "columns" map from our field names to the file's or dataset's column names.
"""
from datetime import date, datetime

from .. import normalize as n

DATE_FORMATS = ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%Y/%m/%d", "%Y-%m-%dT%H:%M:%S.%f",
                "%Y-%m-%dT%H:%M:%S")


def parse_date(value):
    s = n.clean(value)
    if not s:
        return None
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def parse_money(value):
    s = (n.clean(value) or "").replace("$", "").replace(",", "")
    try:
        v = int(round(float(s)))
    except ValueError:
        return None
    return v if v > 0 else None


def to_record(row, spec):
    """One raw row to one record, or None when it has no usable business name."""
    cols = spec.get("columns", {})

    def get(field):
        col = cols.get(field)
        return row.get(col) if col else None

    name = n.clean(get("name"))
    if not name or not n.name_key(name):
        return None
    st = n.state(get("state")) or n.state(spec.get("state"))
    key = n.clean(get("id")) or n.dedupe_key(name, st)
    signals = [spec["signal"]] if spec.get("signal") else []
    return {
        "source": spec["source"],
        "source_key": str(key),
        "dedupe_key": n.dedupe_key(name, st),
        "name": name,
        "phone": n.phone(get("phone")),
        "email": n.email(get("email")),
        "city": n.clean(get("city")),
        "state": st,
        "industry": n.clean(get("industry")) or n.clean(spec.get("industry")),
        "started_on": parse_date(get("started_on")),
        "monthly_revenue": parse_money(get("monthly_revenue")),
        "signals": signals,
    }


def read(spec, today=None):
    """All records from one configured source."""
    kind = spec.get("type")
    if kind == "csv":
        from .csv_source import rows
    elif kind == "open_data":
        from .open_data import rows
    else:
        raise ValueError(f"Unknown source type {kind!r} in {spec.get('source')!r}.")
    out = []
    for row in rows(spec, today or date.today()):
        rec = to_record(row, spec)
        if rec:
            out.append(rec)
    return out
