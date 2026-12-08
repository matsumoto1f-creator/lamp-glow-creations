// deno test --node-modules-dir=none tests/cadence.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  emailTouchesDone,
  icsFeed,
  isCadenceOwner,
  leadsPerDay,
  missingFunction,
  nextStep,
  stopSignals,
  touchDay,
  TOUCHES,
  type CadenceLead,
} from "../src/lib/cadence.ts";

const lead = (over: Partial<CadenceLead> = {}): CadenceLead => ({
  id: 1,
  status: "new",
  started_on: "2026-12-07", // a Monday
  stopped_at: null,
  stop_reason: null,
  ...over,
});
const none = { emailsSent: 0, talkedSince: false };

Deno.test("only Asad's seat owns the cadence", () => {
  assert(isCadenceOwner("asad"));
  assertEquals(isCadenceOwner("stevie"), false);
  assertEquals(isCadenceOwner(null), false);
});

Deno.test("seven touches, three emails and four calls, over fifteen business days", () => {
  assertEquals(TOUCHES.length, 7);
  assertEquals(TOUCHES.filter((t) => t.kind === "email").length, 3);
  assertEquals(
    TOUCHES.map((t) => t.day),
    [1, 2, 4, 6, 9, 11, 15],
  );
  assertEquals(leadsPerDay(200), 50);
});

Deno.test("touch days skip weekends", () => {
  assertEquals(touchDay("2026-12-07", 1), "2026-12-07");
  assertEquals(touchDay("2026-12-07", 6), "2026-12-14"); // Mon + 5 business days
  assertEquals(touchDay("2026-12-07", 15), "2026-12-25");
  assertEquals(touchDay("2026-12-05", 1), "2026-12-07"); // a Saturday start rolls to Monday
});

Deno.test("the first touch is due on the start day", () => {
  const s = nextStep(lead(), [], none, "2026-12-07");
  assertEquals(s.state, "due");
  if (s.state === "due") assertEquals(s.touch.n, 1);
});

Deno.test("sent engine emails cover the email touches in order", () => {
  assertEquals([...emailTouchesDone(2)], [1, 3]);
  const s = nextStep(lead(), [], { emailsSent: 1, talkedSince: false }, "2026-12-07");
  assertEquals(s.state, "upcoming");
  if (s.state === "upcoming") {
    assertEquals(s.touch.n, 2);
    assertEquals(s.on, "2026-12-08");
  }
});

Deno.test("a missed touch stays due and shows late", () => {
  const s = nextStep(lead(), [], { emailsSent: 1, talkedSince: false }, "2026-12-10");
  assertEquals(s.state, "due");
  if (s.state === "due") assert(s.late);
});

Deno.test("a conversation, a do-not-call or a stop ends it", () => {
  assertEquals(nextStep(lead(), [], { emailsSent: 0, talkedSince: true }, "2026-12-07"), {
    state: "stopped",
    reason: "talked",
  });
  assertEquals(nextStep(lead({ status: "do_not_call" }), [], none, "2026-12-07"), {
    state: "stopped",
    reason: "do_not_contact",
  });
  assertEquals(nextStep(lead({ status: "qualified" }), [], none, "2026-12-07"), {
    state: "stopped",
    reason: "status",
  });
  assertEquals(
    nextStep(
      lead({ stopped_at: "2026-12-08T10:00:00Z", stop_reason: "removed" }),
      [],
      none,
      "2026-12-09",
    ),
    { state: "stopped", reason: "removed" },
  );
});

Deno.test("all seven done finishes the lead", () => {
  const marked = [2, 4, 6, 7].map((touch) => ({
    touch,
    outcome: "voicemail" as const,
    done_at: "2026-12-20T00:00:00Z",
  }));
  assertEquals(nextStep(lead(), marked, { emailsSent: 3, talkedSince: false }, "2026-12-28"), {
    state: "stopped",
    reason: "finished",
  });
});

Deno.test("the calendar feed has one all-day event per touch, escaped", () => {
  const ics = icsFeed(
    [
      {
        leadId: 4,
        name: "Joe's Pizza, LLC",
        touch: TOUCHES[1]!,
        on: "2026-12-08",
        url: "https://getlamp.app/x",
      },
    ],
    new Date("2026-12-08T12:00:00Z"),
  );
  assert(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert(ics.includes("DTSTART;VALUE=DATE:20261208"));
  assert(ics.includes("DTEND;VALUE=DATE:20261209"));
  assert(ics.includes("SUMMARY:Call 1: Joe's Pizza\\, LLC"));
  assert(ics.includes("UID:lamp-followup-4-2@getlamp.app"));
});

Deno.test("a lead with no email skips the email touches", () => {
  const s = nextStep(
    lead(),
    [],
    { emailsSent: 0, talkedSince: false, hasEmail: false },
    "2026-12-07",
  );
  assertEquals(s.state, "upcoming");
  if (s.state === "upcoming") assertEquals(s.touch.n, 2);
});

Deno.test("a reply to the email stops the cadence", () => {
  assertEquals(
    nextStep(lead(), [], { emailsSent: 1, talkedSince: false, repliedSince: true }, "2026-12-08"),
    { state: "stopped", reason: "replied" },
  );
  // no reply, no stop: the call on day 2 is due
  assertEquals(
    nextStep(lead(), [], { emailsSent: 1, talkedSince: false, repliedSince: false }, "2026-12-08")
      .state,
    "due",
  );
});

Deno.test("a do-not-contact mark on another lead with the same email or phone stops it", () => {
  assertEquals(nextStep(lead(), [], { ...none, doNotContact: true }, "2026-12-07"), {
    state: "stopped",
    reason: "do_not_contact",
  });
  // an opt-out reply is both a reply and a do-not-contact mark: do-not-contact is the reason shown
  assertEquals(
    nextStep(lead(), [], { ...none, repliedSince: true, doNotContact: true }, "2026-12-07"),
    { state: "stopped", reason: "do_not_contact" },
  );
});

Deno.test("a stop already recorded wins over a reply", () => {
  assertEquals(
    nextStep(
      lead({ stopped_at: "2026-12-08T10:00:00Z", stop_reason: "talked" }),
      [],
      { ...none, repliedSince: true, doNotContact: true },
      "2026-12-09",
    ),
    { state: "stopped", reason: "talked" },
  );
});

Deno.test("stop signals map by lead; a lead with none is not there", () => {
  const by = stopSignals([
    { engine_lead_id: 4, replied_at: "2026-12-08T14:00:00Z", do_not_contact: false },
    { engine_lead_id: 5, replied_at: null, do_not_contact: true },
  ]);
  assertEquals(by.get(4), { repliedSince: true, doNotContact: false });
  assertEquals(by.get(5), { repliedSince: false, doNotContact: true });
  assertEquals(by.get(6), undefined);
  assertEquals(nextStep(lead({ id: 6 }), [], { ...none, ...by.get(6) }, "2026-12-07").state, "due");
});

Deno.test("only a missing database function is let through", () => {
  assert(missingFunction("PGRST202"));
  assert(missingFunction("42883"));
  assertEquals(missingFunction("57014"), false); // a timeout must not hide a stop
  assertEquals(missingFunction(undefined), false);
});
