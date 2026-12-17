// deno test --node-modules-dir=none tests/engine-phone-check.test.ts
// Item 7 (Stevie, 2026-12-17): a pushed lead whose phone is already in the portal is flagged,
// not added as new.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { phoneKey, splitByPhone, type PhoneHit } from "../src/lib/engine-push.ts";
import server from "../src/lib/engine-push.server.ts" with { type: "text" };
import sql from "../supabase/migrations/20261217130000_engine_phone_matches.sql" with { type: "text" };

const lead = (source_key: string, phone: string | null, name = source_key) => ({
  source: "ucc",
  source_key,
  name,
  phone,
  email: null,
  city: null,
  state: null,
  industry: null,
  tier: "A",
  need: null,
  reason: null,
  signals: [],
  first_found: null,
  rep_slug: "zeus",
});

Deno.test("phones compare on their last ten digits", () => {
  assertEquals(phoneKey("(201) 555-0123"), "2015550123");
  assertEquals(phoneKey("+1 201.555.0123"), "2015550123");
  assertEquals(phoneKey("555-0123"), null);
  assertEquals(phoneKey(null), null);
});

Deno.test("a lead whose phone is on a file or another lead is held back and named", () => {
  const hits: PhoneHit[] = [
    {
      phone_key: "2015550123",
      kind: "file",
      label: "Sample Diner",
      source: null,
      source_key: null,
    },
    {
      phone_key: "2015550199",
      kind: "engine lead",
      label: "Old Co",
      source: "ppp",
      source_key: "9",
    },
  ];
  const { fresh, matched } = splitByPhone(
    [lead("1", "201-555-0123"), lead("2", "(201) 555-0199"), lead("3", "201 555 0100")],
    hits,
  );
  assertEquals(
    fresh.map((l) => l.source_key),
    ["3"],
  );
  assertEquals(
    matched.map((m) => m.matches),
    ["file: Sample Diner", "engine lead: Old Co"],
  );
});

Deno.test("the same engine lead pushed again is not a match", () => {
  const hits: PhoneHit[] = [
    { phone_key: "2015550123", kind: "engine lead", label: "A", source: "ucc", source_key: "1" },
  ];
  assertEquals(splitByPhone([lead("1", "2015550123")], hits).fresh.length, 1);
});

Deno.test("two leads in one push with one phone: the second is flagged", () => {
  const { fresh, matched } = splitByPhone(
    [lead("1", "2015550123", "First"), lead("2", "2015550123")],
    [],
  );
  assertEquals(fresh.length, 1);
  assertEquals(matched[0].matches, "engine lead in this push: First");
});

Deno.test("leads without a usable phone still go in", () => {
  assertEquals(splitByPhone([lead("1", null), lead("2", "123")], []).fresh.length, 2);
});

Deno.test("the push checks phones before adding, and still works if the check can't run", () => {
  assert(server.includes('db.rpc("engine_phone_matches" as never, { _keys: keys } as never)'));
  assert(server.includes("if (error) phoneCheck = `not run: ${error.message}`;"));
  assert(server.includes("const { fresh: leads, matched } = splitByPhone(parsed, hits);"));
  assert(server.includes("matched, phone_check: phoneCheck"));
});

Deno.test("the database step is read-only and for the server only", () => {
  assert(!/\b(insert|update|delete)\b/i.test(sql.replace(/--.*$/gm, "")));
  assert(
    sql.includes("grant execute on function public.engine_phone_matches(text[]) to service_role;"),
  );
  assert(
    sql.includes(
      "revoke all on function public.engine_phone_matches(text[]) from public, anon, authenticated;",
    ),
  );
});
