// deno test --node-modules-dir=none tests/stevie-application-design.test.ts
// Stevie (Lamp Admin, 2026-12-14) posted the application exactly as he wants it: "Lamp Working
// Capital Application.pdf", with a filled-in sample. Asad (2026-12-15): "build it to his exact
// design". His page is now the template, and every answer box is his file's own field, moved
// over. These hold the parts that make it his layout rather than the old one.
// The builder imports through "@/", which deno can't resolve, so the builder and the details
// mapping are read as text; the boxes file has no imports and is loaded as code.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { CHECKBOXES, TEXT_FIELDS, type Box } from "../src/lib/application-boxes.ts";
import pdf from "../src/lib/application-pdf.ts" with { type: "text" };
import details from "../src/lib/application-details.ts" with { type: "text" };
import paper from "../src/components/application/paper-application.tsx" with { type: "text" };

const W = 612;
const H = 792;
const overlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

Deno.test("every box is on the letter page and has room", () => {
  for (const [name, [l, t, r, b]] of Object.entries({ ...TEXT_FIELDS, ...CHECKBOXES })) {
    assert(l >= 0 && t >= 0 && r <= W && b <= H, `${name} is off the page`);
    assert(r > l && b > t, `${name} is empty`);
  }
});

Deno.test("no two answer boxes cover each other", () => {
  const all = Object.entries({ ...TEXT_FIELDS, ...CHECKBOXES });
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert(!overlap(all[i]![1], all[j]![1]), `${all[i]![0]} covers ${all[j]![0]}`);
    }
  }
});

Deno.test("his layout: five sections top to bottom, in his order", () => {
  const top = (k: string) => TEXT_FIELDS[k]![1];
  // 1 business, 2 owner #1, 3 owner #2, 4 funding and balances, 5 signatures
  assert(top("legal_name") < top("owner1_first_name"));
  assert(top("owner1_dob") < top("owner2_first_name"));
  assert(top("owner2_dob") < top("amount_requested"));
  assert(top("amount_requested") < top("balance1_funder"));
  assert(top("balance1_funder") < top("balance2_funder"));
  assert(top("balance2_funder") < top("owner1_print_name"));
  assert(top("owner1_print_name") < top("owner2_print_name"));
  // the amount, the term squares and the rep share one row; so do the signature rows
  assertEquals(top("amount_requested"), top("lamp_rep"));
  assert(CHECKBOXES["term_3"]![1] > top("amount_requested"));
  assert(CHECKBOXES["term_3"]![3] < TEXT_FIELDS["amount_requested"]![3]);
  for (const o of [1, 2]) {
    const name = TEXT_FIELDS[`owner${o}_print_name`]!;
    const sig = TEXT_FIELDS[`owner${o}_signature`]!;
    const date = TEXT_FIELDS[`owner${o}_sign_date`]!;
    assert(name[2] < sig[0] && sig[2] < date[0], `owner ${o}: name, signature, date left to right`);
    assert(Math.abs(sig[3] - name[3]) < 1, `owner ${o}: the signature sits on the name's line`);
  }
});

Deno.test("his checkboxes: thirteen squares, each 7pt", () => {
  assertEquals(Object.keys(CHECKBOXES).length, 13);
  for (const [name, [l, t, r, b]] of Object.entries(CHECKBOXES)) {
    assertEquals(Math.round((r - l) * 100) / 100, 7, name);
    assertEquals(Math.round((b - t) * 100) / 100, 7, name);
  }
});

Deno.test("the old template's balances tab is not redrawn on his page", () => {
  assert(!pdf.includes("relabelBalancesTab"));
  assert(!pdf.includes("BALANCES_TAB"));
});

Deno.test("answers print at the size of his sample (9.75pt), on screen just under it", () => {
  assert(pdf.includes("const VALUE_PT = 9.75;"));
  assert(paper.includes('style={{ fontSize: "1.5cqw" }}'));
});

Deno.test("his page prints no $, so money answers carry their own", () => {
  assert(!pdf.includes("dropDollar"));
  for (const line of [
    "monthly_revenue: dollars(b.monthly_revenue),",
    "monthly_card_volume: dollars(b.card_volume),",
    'monthly_rent: b.premises === "rent" ? dollars(b.rent) : "",',
    "amount_requested: dollars(d.request.amount),",
  ]) {
    assert(details.includes(line), line);
  }
  // one "$", never two, when the merchant typed one
  assert(details.includes('const t = s.replace(/\\$/g, "").trim();'));
});

Deno.test("the signed-by block fits inside his signature cell", () => {
  const at = pdf.indexOf("function drawSignedBy(");
  const body = pdf.slice(at, pdf.indexOf("\n}\n", at));
  // drawn from the signature box, not from the old page's fixed heights
  assert(body.includes("const top = t + 0.3;"));
  assert(body.includes("const bottom = b + 2.8;"));
  assert(!body.includes("530.6"));
  const [, t, , b] = TEXT_FIELDS["owner1_signature"]!;
  // the row's rule under the signature line is 4pt below it (712.5 vs 708.7)
  assert(b + 2.8 < 712.5 && t + 0.3 > 693, "bracket stays between the label and the row's rule");
});
