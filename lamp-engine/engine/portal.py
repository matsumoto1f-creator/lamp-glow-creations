"""Handing the day's leads to reps in getlamp.app (Engine leads).

Lamp's site takes them at /api/engine/push with a shared secret in the x-engine-push-secret header:
GET lists the reps who can take leads (and how many untouched leads each already has), POST
{"leads": [...]} puts them in. The secret is read from the environment variable
LAMP_ENGINE_PUSH_SECRET and must match ENGINE_PUSH_SECRET in getlamp.app's settings. It is never
printed or written to a file by this code.

The engine never talks to Lamp's database. The site does that.
"""
import json
import os
import urllib.error
import urllib.request
from datetime import date

MAX_PER_CALL = 500
SECRET_ENV = "LAMP_ENGINE_PUSH_SECRET"


class PortalError(Exception):
    pass


def secret():
    s = os.environ.get(SECRET_ENV, "").strip()
    if not s:
        raise PortalError(f"Set {SECRET_ENV} first (the same value as ENGINE_PUSH_SECRET on getlamp.app).")
    return s


def call(url, method, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "x-engine-push-secret": secret(),
        "content-type": "application/json",
        "user-agent": "lamp-engine",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read().decode("utf-8")).get("error", "")
        except Exception:
            detail = ""
        raise PortalError(f"getlamp.app answered {e.code}. {detail}".strip()) from None


def reps(url, call=call):
    """[{slug, name, fresh}] for every rep who can take leads today."""
    return call(url, "GET").get("reps", [])


def assign(leads, rep_list, per_rep):
    """Shares leads out, best first, one at a time around the reps.

    A rep who already has per_rep or more untouched leads gets none today. Returns
    [(lead_row, rep_slug)] and leaves the rest for tomorrow.
    """
    room = {r["slug"]: max(0, per_rep - int(r.get("fresh") or 0)) for r in rep_list}
    order = [s for s in room if room[s] > 0]
    out, i = [], 0
    for lead in leads:
        if not order:
            break
        slug = order[i % len(order)]
        out.append((lead, slug))
        room[slug] -= 1
        if room[slug] == 0:
            order.remove(slug)
            i = i % len(order) if order else 0
        else:
            i += 1
    return out


def payload(row, slug):
    signals = json.loads(row["signals"])
    return {
        "source": row["source"],
        "source_key": row["source_key"],
        "name": row["name"],
        "phone": row["phone"],
        "email": row["email"],
        "city": row["city"],
        "state": row["state"],
        "industry": row["industry"],
        "tier": row["tier"],
        "reason": row["reason"],
        "signals": signals,
        "first_found": row["first_found"],
        "rep_slug": slug,
    }


def rejected(problems):
    """Numbers (1-based) of the leads Lamp turned away, from its "Lead 3: ..." lines."""
    out = set()
    for p in problems:
        head = p.split(":", 1)[0]
        if head.startswith("Lead ") and head[5:].isdigit():
            out.add(int(head[5:]))
    return out


def push(db, cfg, live=False, call=call, today=None):
    """Sends today's leads. Without live=True it is a dry run: Lamp checks them and saves nothing."""
    url = cfg["portal_url"]
    rows = db.execute(
        """select * from businesses where pushed_on is null and tier in ('A','B','C')
           order by case tier when 'A' then 0 when 'B' then 1 else 2 end, first_found, id"""
    ).fetchall()
    pairs = assign(rows, reps(url, call), int(cfg.get("leads_per_rep", 10)))
    sent, problems, matched = 0, [], []
    for start in range(0, len(pairs), MAX_PER_CALL):
        chunk = pairs[start:start + MAX_PER_CALL]
        body = {"leads": [payload(r, s) for r, s in chunk], "dry_run": not live}
        answer = call(url, "POST", body)
        chunk_problems = answer.get("problems", [])
        problems.extend(chunk_problems)
        matched.extend(answer.get("matched") or [])  # already in Lamp by phone: held back, not added
        if live:
            if "error" in answer:
                raise PortalError(f"getlamp.app stopped part way: {answer['error']}")
            refused = rejected(chunk_problems)
            stamp = (today or date.today()).isoformat()
            for n, (r, s) in enumerate(chunk, start=1):
                if n not in refused:
                    db.execute("update businesses set pushed_on = ?, rep_slug = ? where id = ?",
                               (stamp, s, r["id"]))
            db.commit()  # a later chunk failing must not unmark leads already in Lamp
            sent += int(answer.get("pushed", 0))
        else:
            sent += sum((answer.get("would_push") or {}).values())
    return {"live": live, "leads": sent, "assigned": len(pairs), "problems": problems,
            "matched_by_phone": matched}
