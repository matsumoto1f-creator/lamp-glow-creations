"""A public open-data dataset (the Socrata kind many states and cities run, ending in
/resource/<id>.json). config.json gives the address, the date column, and how many days back to read.

Public datasets limit callers without an app token. If a city or state gives Lamp one, put it in
the environment variable named by "token_env" (never in config.json).
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import timedelta

PAGE = 1000


def fetch(url, headers):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def rows(spec, today, fetch=fetch):
    since = (today - timedelta(days=int(spec.get("days_back", 14)))).isoformat()
    headers = {"Accept": "application/json", "User-Agent": "lamp-engine"}
    token = os.environ.get(spec.get("token_env") or "")
    if token:
        headers["X-App-Token"] = token
    out, offset = [], 0
    limit = int(spec.get("max_rows", 5000))
    while len(out) < limit:
        query = {"$limit": PAGE, "$offset": offset, "$order": ":id"}
        if spec.get("date_column"):
            query["$where"] = f"{spec['date_column']} >= '{since}'"
        page = fetch(spec["url"] + "?" + urllib.parse.urlencode(query), headers)
        if not page:
            break
        out.extend(page)
        if len(page) < PAGE:
            break
        offset += PAGE
    return out[:limit]
