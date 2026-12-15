"""The lead store: one SQLite file. Every business once, with what was seen about it."""
import json
import sqlite3
from datetime import date

SCHEMA = """
create table if not exists businesses (
  id integer primary key,
  dedupe_key text unique not null,
  source text not null,
  source_key text not null,
  name text not null,
  phone text,
  email text,
  city text,
  state text,
  industry text,
  started_on text,
  monthly_revenue integer,
  signals text not null default '[]',
  first_found text not null,
  tier text,
  reason text,
  pushed_on text,
  rep_slug text
);
create table if not exists suppressed (
  value text primary key,
  why text,
  added_on text not null
);
"""


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def upsert(db, rec, today=None):
    """Adds a business or merges a new sighting into the one already stored.

    Fills blanks from the new record and adds its signals; never overwrites a value already kept.
    Returns "new" or "merged".
    """
    today = today or date.today().isoformat()
    row = db.execute("select * from businesses where dedupe_key = ?", (rec["dedupe_key"],)).fetchone()
    if row is None:
        db.execute(
            """insert into businesses (dedupe_key, source, source_key, name, phone, email, city,
               state, industry, started_on, monthly_revenue, signals, first_found)
               values (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (rec["dedupe_key"], rec["source"], rec["source_key"], rec["name"], rec.get("phone"),
             rec.get("email"), rec.get("city"), rec.get("state"), rec.get("industry"),
             rec.get("started_on"), rec.get("monthly_revenue"),
             json.dumps(sorted(set(rec.get("signals") or []))), today),
        )
        return "new"
    fields = ["phone", "email", "city", "industry", "started_on", "monthly_revenue"]
    updates = {f: rec.get(f) for f in fields if row[f] in (None, "") and rec.get(f) not in (None, "")}
    signals = sorted(set(json.loads(row["signals"])) | set(rec.get("signals") or []))
    updates["signals"] = json.dumps(signals)
    sets = ", ".join(f"{k} = ?" for k in updates)
    db.execute(f"update businesses set {sets} where id = ?", (*updates.values(), row["id"]))
    return "merged"


def suppress(db, value, why, today=None):
    """Adds a phone (ten digits), an email, or a name key to the do-not-contact list."""
    db.execute(
        "insert or ignore into suppressed (value, why, added_on) values (?,?,?)",
        (value, why, today or date.today().isoformat()),
    )


def is_suppressed(db, row):
    from .normalize import name_key
    keys = [k for k in (row["phone"], row["email"], name_key(row["name"])) if k]
    if not keys:
        return False
    marks = ",".join("?" * len(keys))
    return db.execute(f"select 1 from suppressed where value in ({marks})", keys).fetchone() is not None
