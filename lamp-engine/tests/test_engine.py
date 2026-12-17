"""Tests for the Lamp Engine. Run from the project folder: python3 -m unittest discover tests

All data here is made up.
"""
import csv
import json
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import run  # noqa: E402
from engine import normalize as n  # noqa: E402
from engine import portal, sheet, store  # noqa: E402
from engine.score import judge, months_between, score_all  # noqa: E402
from engine.sources import open_data, read, to_record  # noqa: E402

TODAY = date(2026, 12, 15)
CFG = json.loads((ROOT / "config.example.json").read_text())


def mem_db():
    return store.connect(":memory:")


def write_csv(path, header, rows):
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


LIST_SPEC = {
    "type": "csv", "source": "list", "signal": "bought_list",
    "columns": {"name": "Business Name", "phone": "Phone", "email": "Email", "city": "City",
                "state": "State", "industry": "Industry", "started_on": "Date Established",
                "monthly_revenue": "Monthly Revenue"},
}
UCC_SPEC = {
    "type": "csv", "source": "ucc-export", "signal": "ucc_filing",
    "columns": {"id": "Filing Number", "name": "Debtor Name", "city": "Debtor City",
                "state": "Debtor State"},
}


class Normalize(unittest.TestCase):
    def test_phone(self):
        self.assertEqual(n.phone("(212) 555-0142"), "2125550142")
        self.assertEqual(n.phone("+1 212.555.0142"), "2125550142")
        self.assertIsNone(n.phone("555-0142"))
        self.assertIsNone(n.phone("012-555-0142"))  # area codes never start with 0 or 1

    def test_name_key_drops_suffixes_and_punctuation(self):
        self.assertEqual(n.name_key("Acme Paving, LLC"), n.name_key("ACME PAVING INC."))
        self.assertEqual(n.name_key("Smith & Sons Co"), "smith and sons")

    def test_state_and_email(self):
        self.assertEqual(n.state(" nj "), "NJ")
        self.assertIsNone(n.state("ON"))  # not a US state
        self.assertEqual(n.email(" Owner@Example.COM "), "owner@example.com")
        self.assertIsNone(n.email("not an email"))


class Sources(unittest.TestCase):
    def test_csv_reads_and_maps_columns(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "list.csv"
            write_csv(p, ["Business Name", "Phone", "Email", "City", "State", "Industry",
                          "Date Established", "Monthly Revenue"],
                      [["Acme Paving LLC", "212-555-0142", "a@acme.test", "Albany", "ny",
                        "Paving", "03/01/2019", "$45,000"],
                       ["", "212-555-0199", "", "", "NY", "", "", ""]])
            recs = read(dict(LIST_SPEC, path=str(p)), TODAY)
        self.assertEqual(len(recs), 1)  # the row with no name is dropped
        r = recs[0]
        self.assertEqual((r["phone"], r["state"], r["started_on"], r["monthly_revenue"]),
                         ("2125550142", "NY", "2019-03-01", 45000))
        self.assertEqual(r["signals"], ["bought_list"])

    def test_missing_csv_is_empty_not_an_error(self):
        self.assertEqual(read(dict(LIST_SPEC, path="/nope/missing.csv"), TODAY), [])

    def test_unknown_type_is_refused(self):
        with self.assertRaises(ValueError):
            read({"type": "ftp", "source": "x"}, TODAY)

    def test_open_data_pages_and_dates(self):
        calls = []

        def fake(url, headers):
            calls.append(url)
            return [{"n": i} for i in range(1000)] if len(calls) == 1 else [{"n": "last"}]

        spec = {"url": "https://data.example.gov/resource/abcd-1234.json",
                "date_column": "issued_date", "days_back": 14}
        got = open_data.rows(spec, TODAY, fetch=fake)
        self.assertEqual(len(got), 1001)
        self.assertEqual(len(calls), 2)
        self.assertIn("2026-12-01", calls[0])  # 14 days back
        self.assertIn("offset=1000", calls[1])


class Store(unittest.TestCase):
    def test_same_business_from_two_lists_is_stored_once_and_merged(self):
        db = mem_db()
        ucc = to_record({"Filing Number": "F-1", "Debtor Name": "ACME PAVING INC",
                         "Debtor State": "NY"}, UCC_SPEC)
        lst = to_record({"Business Name": "Acme Paving, LLC", "Phone": "2125550142",
                         "State": "NY"}, LIST_SPEC)
        self.assertEqual(store.upsert(db, ucc, "2026-12-01"), "new")
        self.assertEqual(store.upsert(db, lst, "2026-12-02"), "merged")
        rows = db.execute("select * from businesses").fetchall()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["phone"], "2125550142")  # blank filled from the second list
        self.assertEqual(json.loads(rows[0]["signals"]), ["bought_list", "ucc_filing"])
        self.assertEqual(rows[0]["first_found"], "2026-12-01")  # kept from the first sighting

    def test_merge_never_overwrites_a_kept_value(self):
        db = mem_db()
        a = to_record({"Business Name": "Acme", "Phone": "2125550142", "State": "NY"}, LIST_SPEC)
        b = to_record({"Business Name": "Acme", "Phone": "3155550100", "State": "NY"}, LIST_SPEC)
        store.upsert(db, a)
        store.upsert(db, b)
        self.assertEqual(db.execute("select phone from businesses").fetchone()[0], "2125550142")

    def test_suppression_by_phone_email_or_name(self):
        db = mem_db()
        store.upsert(db, to_record({"Business Name": "Acme Paving", "Phone": "2125550142",
                                    "State": "NY"}, LIST_SPEC))
        row = db.execute("select * from businesses").fetchone()
        self.assertFalse(store.is_suppressed(db, row))
        store.suppress(db, n.name_key("ACME PAVING LLC"), "asked not to be called")
        self.assertTrue(store.is_suppressed(db, row))


def row_for(db, **fields):
    base = {"Business Name": "Acme Paving", "Phone": "2125550142", "State": "NY",
            "Industry": "Paving", "Date Established": "2019-03-01", "Monthly Revenue": "45000"}
    base.update(fields)
    store.upsert(db, to_record(base, LIST_SPEC))
    return db.execute("select * from businesses order by id desc").fetchone()


class Score(unittest.TestCase):
    def test_months_between(self):
        self.assertEqual(months_between("2026-06-15", TODAY), 6)
        self.assertEqual(months_between("2026-06-16", TODAY), 5)

    def test_fit_checks_give_x_with_a_reason(self):
        cases = [
            ({"Phone": ""}, "No phone"),
            ({"Industry": "Cannabis dispensary"}, "excluded"),
            ({"Date Established": "2026-10-01"}, "minimum is 6"),
            ({"Monthly Revenue": "4000"}, "minimum is $10,000"),
        ]
        for i, (change, words) in enumerate(cases):
            db = mem_db()
            tier, reason = judge(row_for(db, **change), CFG, False, TODAY)
            self.assertEqual(tier, "X", change)
            self.assertIn(words, reason, change)

    def test_states_limit_and_suppressed(self):
        cfg = json.loads(json.dumps(CFG))
        cfg["fit"]["states"] = ["NJ"]
        db = mem_db()
        self.assertEqual(judge(row_for(db), cfg, False, TODAY)[0], "X")
        self.assertIn("do-not-contact", judge(row_for(db), CFG, True, TODAY)[1])

    def test_unknown_age_and_revenue_do_not_fail(self):
        db = mem_db()
        tier, _ = judge(row_for(db, **{"Date Established": "", "Monthly Revenue": ""}), CFG, False, TODAY)
        self.assertNotEqual(tier, "X")

    def test_tiers_follow_points(self):
        db = mem_db()
        # bought_list 0 + years in business 1 + revenue 1 = 2 -> B
        tier, reason = judge(row_for(db), CFG, False, TODAY)
        self.assertEqual(tier, "B")
        self.assertIn("7 years in business", reason)
        # add a UCC filing (3) -> 5 -> A
        store.upsert(db, to_record({"Debtor Name": "Acme Paving Inc", "Debtor State": "NY"}, UCC_SPEC))
        row = db.execute("select * from businesses").fetchone()
        self.assertEqual(judge(row, CFG, False, TODAY)[0], "A")
        # nothing known but a phone -> C
        db2 = mem_db()
        bare = row_for(db2, **{"Date Established": "", "Monthly Revenue": "", "Industry": ""})
        self.assertEqual(judge(bare, CFG, False, TODAY), ("C", "Tier C: fits the basic checks only."))

    def test_score_all_skips_leads_already_handed_out(self):
        db = mem_db()
        row_for(db)
        db.execute("update businesses set pushed_on = '2026-12-01', tier = 'A'")
        self.assertEqual(score_all(db, CFG, TODAY), {"A": 0, "B": 0, "C": 0, "X": 0})


class FakeLamp:
    """Stands in for getlamp.app's /api/engine/push, following its rules."""

    def __init__(self, reps, refuse=()):
        self.reps, self.refuse, self.posts = reps, set(refuse), []

    def __call__(self, url, method, body=None):
        if method == "GET":
            return {"reps": self.reps}
        self.posts.append(body)
        slugs = {r["slug"] for r in self.reps}
        problems, ok = [], {}
        for i, lead in enumerate(body["leads"], start=1):
            if lead["rep_slug"] not in slugs or lead["source_key"] in self.refuse:
                problems.append(f"Lead {i}: refused.")
                continue
            ok[lead["rep_slug"]] = ok.get(lead["rep_slug"], 0) + 1
        if body.get("dry_run"):
            return {"pushed": 0, "would_push": ok, "problems": problems, "dry_run": True}
        return {"pushed": sum(ok.values()), "per_rep": ok, "problems": problems}


def scored_db(count):
    db = mem_db()
    for i in range(count):
        store.upsert(db, to_record({"Business Name": f"Shop {i}", "Phone": f"21255501{i:02d}",
                                    "State": "NY"}, LIST_SPEC))
    db.execute("update businesses set tier = case when id % 3 = 0 then 'A' else 'B' end, reason = 'x'")
    return db


class Portal(unittest.TestCase):
    def test_assign_spreads_best_first_and_respects_room(self):
        reps = [{"slug": "ana", "fresh": 0}, {"slug": "bo", "fresh": 9}, {"slug": "cy", "fresh": 12}]
        pairs = portal.assign(list(range(10)), reps, per_rep=10)
        by = {}
        for lead, slug in pairs:
            by.setdefault(slug, []).append(lead)
        self.assertEqual(by, {"ana": [0, 2, 3, 4, 5, 6, 7, 8, 9], "bo": [1]})
        self.assertEqual(portal.assign([1, 2], [], 10), [])

    def test_dry_run_saves_nothing(self):
        db = scored_db(5)
        lamp = FakeLamp([{"slug": "ana", "fresh": 0}])
        out = portal.push(db, CFG, live=False, call=lamp)
        self.assertEqual(out["leads"], 5)
        self.assertTrue(lamp.posts[0]["dry_run"])
        self.assertEqual(db.execute("select count(*) from businesses where pushed_on is not null").fetchone()[0], 0)

    def test_live_marks_only_what_lamp_took(self):
        db = scored_db(4)
        refuse_key = db.execute("select source_key from businesses where tier='A'").fetchone()[0]
        lamp = FakeLamp([{"slug": "ana", "fresh": 0}], refuse=[refuse_key])
        out = portal.push(db, CFG, live=True, call=lamp, today=TODAY)
        self.assertEqual(out["leads"], 3)
        self.assertFalse(lamp.posts[0]["dry_run"])
        marked = db.execute("select source_key from businesses where pushed_on = '2026-12-15'").fetchall()
        self.assertEqual(len(marked), 3)
        self.assertNotIn(refuse_key, [m[0] for m in marked])
        # A leads go first in the posted order
        self.assertEqual(lamp.posts[0]["leads"][0]["tier"], "A")

    def test_leads_lamp_already_has_by_phone_are_reported_and_not_resent(self):
        db = scored_db(2)
        lamp = FakeLamp([{"slug": "ana", "fresh": 0}])
        held = {"source": "x", "source_key": "k", "name": "Shop 0", "phone": "2125550100",
                "matches": "file: Shop 0"}
        real = lamp
        def answer(url, method="GET", body=None):
            out = real(url, method, body)
            if method == "POST":
                out = {**out, "matched": [held]}
            return out
        out = portal.push(db, CFG, live=True, call=answer, today=TODAY)
        self.assertEqual(out["matched_by_phone"], [held])
        # held-back leads are marked too, so tomorrow's run doesn't send them again
        self.assertEqual(db.execute("select count(*) from businesses where pushed_on is null").fetchone()[0], 0)

    def test_payload_has_only_the_fields_lamp_reads(self):
        db = scored_db(1)
        lead = portal.payload(db.execute("select * from businesses").fetchone(), "ana")
        self.assertEqual(set(lead), {"source", "source_key", "name", "phone", "email", "city",
                                     "state", "industry", "tier", "reason", "signals",
                                     "first_found", "rep_slug"})

    def test_x_and_unscored_leads_are_never_sent(self):
        db = scored_db(3)
        db.execute("update businesses set tier = 'X' where id = 1")
        db.execute("update businesses set tier = null where id = 2")
        lamp = FakeLamp([{"slug": "ana", "fresh": 0}])
        portal.push(db, CFG, live=True, call=lamp)
        self.assertEqual(len(lamp.posts[0]["leads"]), 1)

    def test_no_secret_means_no_call(self):
        old = os.environ.pop(portal.SECRET_ENV, None)
        try:
            with self.assertRaises(portal.PortalError):
                portal.call("http://127.0.0.1:9/", "GET")
        finally:
            if old is not None:
                os.environ[portal.SECRET_ENV] = old

    def test_rejected_reads_lamps_problem_lines(self):
        self.assertEqual(portal.rejected(["Lead 3: no rep.", "Lead 12: x", "Send { leads }"]), {3, 12})


class EndToEnd(unittest.TestCase):
    def test_collect_score_sheet(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            write_csv(d / "ucc.csv", ["Filing Number", "Debtor Name", "Debtor City", "Debtor State"],
                      [["F-1", "Acme Paving Inc", "Albany", "NY"], ["F-2", "Bright Dental PC", "Troy", "NY"]])
            write_csv(d / "list.csv", ["Business Name", "Phone", "State", "Industry",
                                       "Date Established", "Monthly Revenue"],
                      [["Acme Paving LLC", "212-555-0142", "NY", "Paving", "2019-03-01", "45000"],
                       ["Green Leaf Cannabis", "212-555-0177", "NY", "Cannabis", "2020-01-01", "90000"]])
            cfg = json.loads(json.dumps(CFG))
            cfg["sources"] = [dict(UCC_SPEC, path=str(d / "ucc.csv")),
                              dict(LIST_SPEC, path=str(d / "list.csv")),
                              {"type": "ftp", "source": "broken"}]
            db = mem_db()
            got = run.collect(db, cfg, TODAY)
            self.assertEqual(got["ucc-export"], {"read": 2, "new": 2})
            self.assertEqual(got["list"], {"read": 2, "new": 1})
            self.assertTrue(got["broken"].startswith("error"))  # one bad source, the rest still ran
            counts = score_all(db, cfg, TODAY)
            self.assertEqual(counts, {"A": 1, "B": 0, "C": 0, "X": 2})  # Bright Dental has no phone
            out = d / "sheet.csv"
            self.assertEqual(sheet.write(db, str(out)), 1)
            lines = out.read_text().splitlines()
            self.assertTrue(lines[1].startswith("A,Acme Paving Inc,(212) 555-0142"))


if __name__ == "__main__":
    unittest.main()
