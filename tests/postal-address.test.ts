// deno test --node-modules-dir=none tests/postal-address.test.ts
// CAN-SPAM: every commercial email carries a valid postal address. SITE.address was empty, so the
// site footer and every merchant email footer left it out (Lamp Legal & Compliance, open item).
// Asad confirmed this address on 2026-11-10. These tests fail if it goes blank again.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { SITE } from "../src/lib/site.ts";
import { orgJsonLd } from "../src/lib/org-json-ld.ts";
import { finishEmail, inviteEmail, reminderEmail } from "../src/lib/application-links.ts";
import layout from "../src/components/site/layout.tsx" with { type: "text" };

const ADDRESS = "206 E Broad St, Westfield, NJ 07090";

Deno.test("SITE.address is the confirmed Westfield address", () => {
  assertEquals(SITE.address, ADDRESS);
  assertEquals(SITE.legalName, "Lamp Capital Group LLC");
});

Deno.test("the site footer prints the address when SITE.address is set", () => {
  assert(layout.includes("{SITE.address && <li>{SITE.address}</li>}"));
});

Deno.test("structured data ships the address as a PostalAddress", () => {
  const a = orgJsonLd(SITE).address as Record<string, string>;
  assertEquals(a.streetAddress, "206 E Broad St");
  assertEquals(a.addressLocality, "Westfield");
  assertEquals(a.addressRegion, "NJ");
  assertEquals(a.postalCode, "07090");
});

const base = {
  firstName: "Sam",
  businessName: "Test Co",
  repName: "Rep",
  note: "",
  url: "https://getlamp.app/application/rep/tok",
  legalName: SITE.legalName,
  address: SITE.address,
};

Deno.test("invite, finish and reminder emails carry the legal name and postal address", () => {
  const mails = {
    invite: inviteEmail(base),
    finish: finishEmail({ ...base, repPhone: null, site: "https://getlamp.app" }),
    reminder: reminderEmail({ ...base, n: 1, stopUrl: "https://getlamp.app/stop/tok" }),
  };
  for (const [name, m] of Object.entries(mails)) {
    assert(m.text.includes(`${SITE.legalName} · ${ADDRESS}`), `${name}: text footer`);
    assert(m.html.includes(ADDRESS), `${name}: html footer`);
  }
});
