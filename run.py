#!/usr/bin/env python3
"""Lamp Engine. One command per step; `daily` runs them in order.

  python3 run.py collect            read every source in config.json into the lead store
  python3 run.py score              tier every lead not yet handed out (A, B, C, or X = don't call)
  python3 run.py sheet [file.csv]   write today's A and B leads as a call sheet
  python3 run.py push               dry run: Lamp checks the leads and saves nothing
  python3 run.py push --live        hand the leads to reps in getlamp.app
  python3 run.py suppress VALUE WHY add a phone, email or business name to do-not-contact
  python3 run.py status             counts in the store
  python3 run.py daily [--live]     collect, score, sheet, push

Settings: config.json (copy config.example.json). Data: data/leads.sqlite.
"""
import json
import sys
from datetime import date
from pathlib import Path

from engine import normalize, sheet, store
from engine.portal import PortalError, push
from engine.score import score_all
from engine.sources import read

HERE = Path(__file__).resolve().parent


def load_config(path=None):
    p = Path(path) if path else HERE / "config.json"
    if not p.exists():
        raise SystemExit(f"No {p.name}. Copy config.example.json to config.json and fill it in.")
    return json.loads(p.read_text())


def open_store(cfg):
    path = HERE / cfg.get("store", "data/leads.sqlite")
    path.parent.mkdir(parents=True, exist_ok=True)
    return store.connect(str(path))


def collect(db, cfg, today=None):
    out = {}
    for spec in cfg.get("sources", []):
        if spec.get("off"):
            continue
        try:
            recs = read(spec, today)
        except Exception as e:  # one broken source must not stop the others
            out[spec.get("source", "?")] = f"error: {e}"
            continue
        new = sum(store.upsert(db, r, (today or date.today()).isoformat()) == "new" for r in recs)
        out[spec["source"]] = {"read": len(recs), "new": new}
    db.commit()
    return out


def status(db):
    q = "select coalesce(tier,'unscored') t, count(*) n from businesses where pushed_on is null group by t"
    waiting = {r["t"]: r["n"] for r in db.execute(q)}
    handed = db.execute("select count(*) from businesses where pushed_on is not null").fetchone()[0]
    blocked = db.execute("select count(*) from suppressed").fetchone()[0]
    return {"waiting": waiting, "handed_out": handed, "do_not_contact": blocked}


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    cmd, rest = argv[0], argv[1:]
    cfg = load_config()
    db = open_store(cfg)
    live = "--live" in rest
    try:
        if cmd == "collect":
            print(json.dumps(collect(db, cfg), indent=2))
        elif cmd == "score":
            print(json.dumps(score_all(db, cfg)))
            db.commit()
        elif cmd == "sheet":
            path = rest[0] if rest and not rest[0].startswith("-") else str(HERE / "data" / f"call-sheet-{date.today()}.csv")
            print(f"{sheet.write(db, path)} leads written to {path}")
        elif cmd == "push":
            print(json.dumps(push(db, cfg, live=live), indent=2))
        elif cmd == "suppress":
            if len(rest) < 2:
                raise SystemExit("Usage: run.py suppress VALUE WHY")
            value = normalize.phone(rest[0]) or normalize.email(rest[0]) or normalize.name_key(rest[0])
            store.suppress(db, value, " ".join(rest[1:]))
            db.commit()
            print(f"Added to do-not-contact: {value}")
        elif cmd == "status":
            print(json.dumps(status(db), indent=2))
        elif cmd == "daily":
            print(json.dumps(collect(db, cfg), indent=2))
            print(json.dumps(score_all(db, cfg)))
            db.commit()
            path = str(HERE / "data" / f"call-sheet-{date.today()}.csv")
            print(f"{sheet.write(db, path)} leads written to {path}")
            print(json.dumps(push(db, cfg, live=live), indent=2))
        else:
            print(f"Unknown command {cmd!r}.\n{__doc__}")
            return 2
    except PortalError as e:
        print(f"Push stopped: {e}")
        return 1
    finally:
        db.commit()
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
