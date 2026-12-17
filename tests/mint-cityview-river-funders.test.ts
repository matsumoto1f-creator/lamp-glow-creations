// deno test --node-modules-dir=none tests/mint-cityview-river-funders.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import sql from "../supabase/migrations/20261217120000_mint_cityview_river_funders.sql" with { type: "text" };

const inserts = sql.split(/\ninsert into public\.funders/).slice(1);
const block = (name: string) => {
  const b = inserts.find((s) => s.includes(`'${name}', 'direct'`));
  assert(b, name);
  return b;
};

Deno.test("adds exactly three lenders, data only", () => {
  assertEquals(inserts.length, 3);
  assert(!/\b(alter|drop|delete|update|truncate|create)\b/i.test(sql.replace(/--.*$/gm, "")));
});

Deno.test("every lender starts with auto-send off", () => {
  for (const n of ["Mint Funding", "Cityview Funding", "River Advance"])
    assert(/'direct', (true|false), false,/.test(block(n)), n);
});

Deno.test("a lender already on the Funders page is never touched", () => {
  assert(
    block("Mint Funding").includes(
      "where not exists (select 1 from public.funders where name ilike '%mint%')",
    ),
  );
  assert(block("Cityview Funding").includes("name ilike '%cityview%' or name ilike '%city view%'"));
  assert(block("River Advance").includes("name ilike '%river advance%'"));
});

Deno.test("Mint's box matches its ISO sheet", () => {
  const b = block("Mint Funding");
  assert(b.includes("10000, 3000000,"));
  assert(b.includes("30000, 6,"));
  assert(b.includes("4, 35,"));
  assert(b.includes("'deals@mintfunding.com', array['ezra@mintfunding.com']"));
  assert(!b.includes("min_credit_score"), "Mint has no FICO minimum");
});

Deno.test("Cityview's box matches its guidelines", () => {
  const b = block("Cityview Funding");
  assert(b.includes("10000, 500000,"));
  assert(b.includes("40000, 12,"));
  assert(b.includes("array['auto sales', 'car dealer', 'dealership', 'crypto']"));
  assert(b.includes("array['TX']"));
  assert(b.includes("'subs@cityviewfunding.com', array['jacob@cityviewfunding.com']"));
});

Deno.test("River Advance stays out of matching until it is onboarded", () => {
  const b = block("River Advance");
  assert(b.includes("'River Advance', 'direct', false, false,"));
  assert(b.includes("'718-288-8644', null,"), "no submission address yet");
});
