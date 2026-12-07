// deno test --node-modules-dir=none tests/add-lead.test.ts
//
// Asad, 2026-12-07: "they want to be able to manually add leads, but if a lead is already in the
// database it should just bring it up for them to click on. If they type in info that doesn't exist
// it'll allow them to add the lead manually."
import { assert, assertEquals } from "jsr:@std/assert@1";
import { blocksAdd, phone10, readyToAdd, takenLine, worthSearching } from "../src/lib/add-lead.ts";
import migration from "../supabase/migrations/20261207150000_add_lead_by_hand.sql" with { type: "text" };
import panel from "../src/components/staff/add-lead.tsx" with { type: "text" };
import leads from "../src/components/staff/engine-leads.tsx" with { type: "text" };

Deno.test("phone numbers compare on their last 10 digits, however they're typed", () => {
  assertEquals(phone10("(212) 555-0103"), "2125550103");
  assertEquals(phone10("+1 212.555.0103"), "2125550103");
  assertEquals(phone10("555-0103"), "5550103");
});

Deno.test("look-ups start at a whole phone, an email or 3 letters of a name", () => {
  const blank = { name: "", phone: "", email: "" };
  assert(!worthSearching(blank));
  assert(!worthSearching({ ...blank, name: "ab" }));
  assert(worthSearching({ ...blank, name: "abc" }));
  assert(!worthSearching({ ...blank, phone: "555-0103" }));
  assert(worthSearching({ ...blank, phone: "212 555 0103" }));
  assert(worthSearching({ ...blank, email: "a@b" }));
});

Deno.test("adding needs a name and a whole phone; a same phone or email blocks it", () => {
  assert(!readyToAdd({ name: "Hudson Glass", phone: "555-0103" }));
  assert(readyToAdd({ name: "Hudson Glass", phone: "(212) 555-0103" }));
  assert(blocksAdd({ matched_on: "phone" }) && blocksAdd({ matched_on: "email" }));
  assert(!blocksAdd({ matched_on: "name" }));
  assertEquals(
    takenLine(null),
    "Already in Lamp, with another rep. Ask an admin if it should be yours.",
  );
  assert(takenLine("Zeus").includes("with Zeus"));
});

Deno.test("database: the same phone or email is checked again when adding, under a lock", () => {
  const add = migration.slice(
    migration.indexOf("create or replace function public.add_lead_by_hand("),
  );
  assert(add.includes("perform pg_advisory_xact_lock(hashtext('add_lead_by_hand:' || p));"));
  // the duplicate check comes before the insert, and covers every lead, not just the caller's
  assert(
    add.indexOf("from public.engine_leads l") < add.indexOf("insert into public.engine_leads"),
  );
  assert(add.includes("return jsonb_build_object('result', 'exists', 'id', dup.id);"));
  assert(add.includes("'result', 'taken'"));
  // a rep can't put a lead on someone else
  assert(add.includes("rep := me;"));
});

Deno.test(
  "database: someone else's lead shows only for the exact phone or email, with no details",
  () => {
    const find = migration.slice(
      migration.indexOf("create or replace function public.find_lead_matches("),
      migration.indexOf("create or replace function public.add_lead_by_hand("),
    );
    assert(find.includes("where h.open_ok or h.why in ('phone', 'email')"));
    for (const col of ["id", "name", "city", "state", "phone", "status"])
      assert(find.includes(`case when h.open_ok then h.${col} end`), col);
    // a private book's rep is never named
    assert(find.includes("not public.rep_book_hidden(h.rep_slug)"));
    assert(
      migration.includes(
        "revoke all on function public.find_lead_matches(text, text, text) from public, anon;",
      ),
    );
  },
);

Deno.test("panel: Add only when nothing has that phone or email; matches open the lead", () => {
  assert(
    panel.includes("const canAdd = readyToAdd(lead) && !blocked && !looking && matches !== null;"),
  );
  assert(panel.includes("onClick={() => onOpen(m.id!)}"));
  assert(leads.includes("onOpen={openLead}"));
  assert(leads.includes("data-add-lead-toggle"));
});

Deno.test("what's new goes out with it", () => {
  assert(migration.includes("select public.announce(\n  'New: add a lead by hand',"));
});
