// deno test --node-modules-dir=none tests/velocity-funder-rules.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { buildMime, ccList, copyTo } from "../src/lib/funder-send.ts";
import sql from "../supabase/migrations/20261215120000_velocity_funder_rules.sql" with { type: "text" };
import page from "../src/components/staff/funders.tsx" with { type: "text" };
import details from "../src/lib/application-details.ts" with { type: "text" };
import server from "../src/lib/funder-send.server.ts" with { type: "text" };

Deno.test("ccList keeps valid addresses once each, at most five", () => {
  assertEquals(
    ccList(["Ashleigh@velocitycg.com", " ashleigh@velocitycg.com ", "bad", null, "a@b"]),
    ["ashleigh@velocitycg.com"],
  );
  assertEquals(ccList(undefined), []);
  assertEquals(ccList(["x@y.com, z@y.com"]), []);
  assertEquals(ccList(["1@a.co", "2@a.co", "3@a.co", "4@a.co", "5@a.co", "6@a.co"]).length, 5);
});

Deno.test("the send copies the funder's cc addresses", () => {
  assert(server.includes('.select("contact_name, cc_emails")'));
  assert(server.includes("const cc = ccList(contact.data?.cc_emails);"));
  // the person sees who gets a copy: in the preview, the timeline and the result
  assert(server.includes("${p.match.submission_email}${copyTo(ccList(copy.data?.cc_emails))}"));
  assert(server.includes("at ${f.submission_email}${copyTo(cc)}"));
  assert(server.includes('detail: `${f.submission_email ?? ""}${copyTo(cc)}`'));
  assertEquals(copyTo(["ashleigh@velocitycg.com"]), ", copy to ashleigh@velocitycg.com");
  assertEquals(copyTo([]), "");
  const raw = buildMime({
    from: "Lamp <a@b.co>",
    to: "subs@velocitycg.com",
    cc: ccList(["ashleigh@velocitycg.com"]),
    subject: "s",
    body: "b",
    attachments: [],
    boundary: "x",
  });
  assert(raw.includes("Cc: ashleigh@velocitycg.com\r\n"));
});

Deno.test("migration adds the five optional columns", () => {
  for (const c of [
    "max_negative_days integer",
    "min_deposit_count integer",
    "max_holdback_pct numeric(5, 2)",
    "min_ownership_pct numeric(5, 2)",
    "cc_emails text[] not null default '{}'",
  ])
    assert(sql.includes(`add column if not exists ${c}`), c);
});

Deno.test("matcher reads statements and ownership, and only blocks on trusted figures", () => {
  assert(sql.includes("coalesce(s.confirmed, s.figures)"));
  assert(sql.includes("sr_trusted := sr_trusted or coalesce((sr ->> 'verified')::boolean, false)"));
  assert(sql.includes("neg / sr_months > f.max_negative_days"));
  assert(sql.includes("dcount >= f.min_deposit_count"));
  assert(sql.includes("hold * 100 <= f.max_holdback_pct"));
  assert(sql.includes("own < f.min_ownership_pct"));
  // every statement-based blocker has an untrusted twin that is only a check
  assertEquals((sql.match(/statements not confirmed/g) ?? []).length, 3);
  // the earlier rules are carried over unchanged
  for (const old of [
    "deposits under the $%s monthly minimum",
    "credit under %s",
    "does not fund %s",
    "%s open positions, maximum %s",
  ])
    assert(sql.includes(old), old);
  assert(sql.includes("grant execute on function public._funder_matches(uuid) to service_role;"));
});

Deno.test("Velocity is seeded once, never auto-sending, without touching an existing row", () => {
  assert(
    sql.includes("where not exists (select 1 from public.funders where name ilike '%velocity%')"),
  );
  assert(sql.includes("'Velocity Capital Group', 'direct', true, false"));
  assert(sql.includes("20000, 500, 8"));
  assert(sql.includes("3, 5, 30, 51"));
  assert(sql.includes("'subs@velocitycg.com', array['ashleigh@velocitycg.com']"));
});

Deno.test("Velocity's industry list blocks only the prohibited labels", () => {
  const list = sql
    .match(/array\['law firm'[\s\S]*?\]/)![0]
    .match(/'([^']+)'/g)!
    .map((x) => x.slice(1, -1));
  // the matcher blocks when either side contains the other
  const blocks = (ind: string) => list.some((x) => ind.includes(x) || x.includes(ind));
  // every label on the full application, lowercased as the matcher does
  const labels = details
    .match(/export const INDUSTRIES = \[([\s\S]*?)\];/)![1]
    .match(/"([^"]+)"/g)!
    .map((x) => x.slice(1, -1).toLowerCase());
  assertEquals(labels.filter(blocks), [
    "auto sales",
    "gas station or convenience store",
    "real estate",
    "transportation or trucking",
  ]);
  for (const no of [
    "law firm",
    "vape shop",
    "used car dealership",
    "cannabis dispensary",
    "church",
  ])
    assert(blocks(no), no);
});

Deno.test("a quick-apply industry id is matched by its full label", () => {
  assert(sql.includes("when 'auto' then 'Auto repair'"));
  assert(sql.includes("when 'medical' then 'Healthcare, medical or dental'"));
  assert(sql.includes("when 'other' then null"));
});

Deno.test("the Funders page edits the new fields", () => {
  for (const k of [
    "max_negative_days",
    "min_deposit_count",
    "max_holdback_pct",
    "min_ownership_pct",
    "cc_emails",
  ]) {
    assert(page.includes(`set("${k}")`), k);
    assert(page.includes(`${k}:`), k);
  }
  assert(page.includes("cc_emails: listOf(d.cc_emails)"));
  assert(page.includes("with a copy to ${f.cc_emails.join"));
});
