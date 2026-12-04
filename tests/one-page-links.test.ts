// deno test --node-modules-dir=none tests/one-page-links.test.ts
//
// Asad, 2026-12-04: "I need all the funding applications that go out from the lead detail
// templates to be the one pager sheet form." Every email kind a rep picks on a lead's page (the
// application, thanks, not right now, wants options first, has an offer), every copied link,
// every resend and every reminder now carries getlamp.app/application/<rep>/pdf?i=<token>: the
// one-page Working Capital Application, not the step-by-step form.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { EMAIL_KINDS, inviteEmail, kindLinks, personalUrl } from "../src/lib/application-links.ts";
import server from "../src/lib/application-links.server.ts" with { type: "text" };
import reminders from "../src/lib/finish-reminders.server.ts" with { type: "text" };
import sendPanel from "../src/components/staff/send-applications.tsx" with { type: "text" };

const TOKEN = "t".repeat(43);
const URL = personalUrl("https://getlamp.app", "asad", TOKEN);

Deno.test("a personal link opens the one-page form", () => {
  assertEquals(URL, `https://getlamp.app/application/asad/pdf?i=${TOKEN}`);
  assertEquals(
    personalUrl("https://getlamp.app/", "zeus", TOKEN),
    `https://getlamp.app/application/zeus/pdf?i=${TOKEN}`,
  );
});

Deno.test("every email kind carries the one-page link, and nothing else of the application", () => {
  for (const kind of EMAIL_KINDS) {
    for (const filled of [false, true]) {
      const mail = inviteEmail({
        firstName: "Test",
        businessName: "Test Trucking LLC",
        repName: "Asad Matsumoto",
        note: "",
        url: URL,
        legalName: "Lamp Capital Group LLC",
        address: "",
        kind,
        ...(filled ? { filled: true } : {}),
      });
      for (const body of [mail.text, mail.html]) {
        assert(body.includes(`/application/asad/pdf?i=${TOKEN}`), `${kind}: no one-page link`);
        // no step-by-step personal link anywhere in it
        assert(!/\/application\/asad\?i=/.test(body), `${kind}: step-by-step link`);
        assert(!/\bloan\b/i.test(body), `${kind}: says loan`);
      }
    }
  }
});

Deno.test("the softer emails' other pages still resolve from a one-page link", () => {
  const l = kindLinks(URL);
  assertEquals(l.offerCheck, "https://getlamp.app/offer-check");
  assertEquals(l.howItWorks, "https://getlamp.app/how-it-works");
});

Deno.test("server: every personal link it makes is the one-page one", () => {
  // the step-by-step builder is no longer used for a token link anywhere on the send path
  assert(!server.includes("applicationUrl("), "application-links.server.ts builds a step link");
  assert(!server.includes("paperLink("), "the form choice is gone: always the one-page form");
  for (const line of [
    "return personalUrl(SITE_URL(), repSlug, await remindToken(", // send again, resend, file link
    "url = personalUrl(SITE_URL(), rep.slug, token);", // a new send
    "url: personalUrl(SITE_URL(), rep.slug, body.token),", // filled in on the phone, to sign
  ])
    assert(server.includes(line), line);
});

Deno.test("reminders for a sent link open the one-page form too", () => {
  assert(
    reminders.includes(
      "personalUrl(site, i.rep_slug, await remindToken(secret, i.id, i.token_hash)),",
    ),
  );
});

Deno.test("the staff preview shows the one-page link", () => {
  assert(sendPanel.includes('url: `${applicationPdfUrl(origin(), sender || "you")}?i=…`,'));
});
