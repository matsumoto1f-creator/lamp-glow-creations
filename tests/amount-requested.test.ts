// deno test --node-modules-dir=none tests/amount-requested.test.ts
// Stevie's 2026-12-16 review: OTI's signed form printed "00000001" in the amount box and the
// notices said $1; Tactical's said $15. A request must be a real amount before anyone signs.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { requestAmount, requestText } from "../src/lib/request-amount.ts";
import details from "../src/lib/application-details.ts" with { type: "text" };
import paperForm from "../src/lib/paper-form.ts" with { type: "text" };
import fields from "../src/components/application/fields.tsx" with { type: "text" };
import link from "../src/components/application/link-application.tsx" with { type: "text" };
import paper from "../src/components/application/paper-application.tsx" with { type: "text" };
import staff from "../src/components/staff/file-application.tsx" with { type: "text" };
import send from "../src/lib/funder-send.server.ts" with { type: "text" };

Deno.test("slips are not an amount", () => {
  for (const v of ["00000001", "1", "15", "4999", "0", "", "abc", "99999999999", undefined, null])
    assertEquals(requestAmount(v), null, String(v));
});

Deno.test("real requests read the same however they are typed", () => {
  assertEquals(requestAmount("150000"), 150000);
  assertEquals(requestAmount("150,000"), 150000);
  assertEquals(requestAmount("$150k"), 150000);
  assertEquals(requestAmount("5000"), 5000);
  assertEquals(requestAmount("1.5m"), 1500000);
  assertEquals(requestText("0150000"), "$150,000");
  assertEquals(requestText("00000001"), "");
});

Deno.test("the application can't be signed with a slip in the amount", () => {
  assert(
    details.includes(
      'requestAmount(d.request.amount) !== null,\n    "amount requested (between $5,000 and $10,000,000)"',
    ),
  );
  assert(paperForm.includes("ok: (d) => requestAmount(d.request.amount) !== null,"));
});

Deno.test("the signed form prints the amount as dollars, never as typed", () => {
  assert(details.includes("amount_requested: requestText(d.request.amount),"));
  assert(!details.includes("amount_requested: d.request.amount,"));
});

Deno.test("every place that saves or shows the amount uses the checked value", () => {
  assert(link.includes("amount_requested: requestAmount(clean.request.amount),"));
  assert(paper.includes("amount_requested: requestAmount(clean.request.amount),"));
  assert(staff.includes("requestText(d.request.amount)"));
  // the dollar box drops leading zeros as they are typed
  assert(fields.includes('.replace(/^0+(?=\\d)/, "")'));
});

Deno.test("the email to a lender never quotes a slip as the amount", () => {
  assert(
    send.includes(
      'requested: requestAmount(req.amount) ?? requestAmount(String(a.amount_requested ?? "")),',
    ),
  );
});
