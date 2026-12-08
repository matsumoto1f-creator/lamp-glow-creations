// deno test --node-modules-dir=none tests/cadence.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  addBusinessDays,
  doneDays,
  emailTouchesDone,
  icsFeed,
  isCadenceOwner,
  LAST_DAY,
  leadsPerDay,
  missingFunction,
  nextStep,
  planWords,
  stopSignals,
  touchDay,
  touchOrder,
  TOUCHES,
  type CadenceLead,
  type MarkedTouch,
} from "../src/lib/cadence.ts";
import { holidays, isHoliday, isOffDay } from "../src/lib/holidays.ts";

const lead = (over: Partial<CadenceLead> = {}): CadenceLead => ({
  id: 1,
  status: "new",
  started_on: "2026-12-07", // a Monday
  stopped_at: null,
  stop_reason: null,
  ...over,
});
const none = { emailsSent: 0, talkedSince: false };
const mark = (touch: number, done_at: string): MarkedTouch => ({
  touch,
  outcome: "voicemail",
  done_at,
});

Deno.test("only Asad's seat owns the cadence", () => {
  assert(isCadenceOwner("asad"));
  assertEquals(isCadenceOwner("stevie"), false);
  assertEquals(isCadenceOwner(null), false);
});

Deno.test("the 7-touch standard: three emails and four calls over eight business days", () => {
  assertEquals(TOUCHES.length, 7);
  assertEquals(TOUCHES.filter((t) => t.kind === "email").length, 3);
  assertEquals(
    TOUCHES.map((t) => [t.day, t.kind]),
    [
      [1, "email"],
      [1, "call"],
      [2, "email"],
      [3, "call"],
      [4, "call"],
      [5, "email"],
      [8, "call"],
    ],
  );
  assertEquals(LAST_DAY, 8);
  assertEquals(
    planWords(),
    "email and call day 1, email day 2, call day 3, call day 4, email day 5, last call day 8",
  );
  assertEquals(leadsPerDay(200), 50);
});

Deno.test("stored touch ids keep their meaning from the first version", () => {
  // follow_up_touches rows made before 12-08 store these ids: the same id is the same touch
  const byId = new Map(TOUCHES.map((t) => [t.n, t.label]));
  assertEquals(byId.get(2), "Call 1");
  assertEquals(byId.get(4), "Call 2");
  assertEquals(byId.get(5), "Email 3");
  assertEquals(byId.get(6), "Call 3");
  assertEquals(byId.get(7), "Last call");
  assertEquals(new Set(TOUCHES.map((t) => t.n)).size, 7);
  // the order shown is the order they happen
  assertEquals(touchOrder(TOUCHES.find((t) => t.n === 6)!), 5);
  assertEquals(touchOrder(TOUCHES.find((t) => t.n === 5)!), 6);
});

Deno.test("holidays: federal holidays as observed, plus Dec 24 and Dec 31", () => {
  assertEquals([...holidays(2026)].sort(), [
    "2026-01-01",
    "2026-01-19",
    "2026-02-16",
    "2026-05-25",
    "2026-06-19",
    "2026-07-03", // July 4 is a Saturday: the Friday before
    "2026-09-07",
    "2026-10-12",
    "2026-11-11",
    "2026-11-26",
    "2026-12-24",
    "2026-12-25",
    "2026-12-31",
  ]);
  assert(isHoliday("2027-07-05")); // July 4, 2027 is a Sunday: the Monday after
  assert(isHoliday("2027-06-18")); // Juneteenth 2027 is a Saturday: the Friday before
  assert(isHoliday("2027-12-24") && isHoliday("2027-12-31"));
  assertEquals(isHoliday("2026-12-28"), false);
  assert(isOffDay("2026-12-26")); // a Saturday
  assertEquals(isOffDay("2026-12-23"), false);
});

Deno.test("touch days skip weekends and holidays", () => {
  assertEquals(touchDay("2026-12-07", 1), "2026-12-07");
  assertEquals(touchDay("2026-12-07", 6), "2026-12-14"); // Mon + 5 business days
  assertEquals(touchDay("2026-12-07", 15), "2026-12-29"); // Dec 24 and 25 are skipped
  assertEquals(touchDay("2026-12-05", 1), "2026-12-07"); // a Saturday start rolls to Monday
  assertEquals(touchDay("2026-12-24", 1), "2026-12-28"); // a holiday start rolls past the weekend
  // a lead started Thu Dec 17: email 3 on Wed Dec 23, the last call on Wed Dec 30 (Dec 31 is off)
  assertEquals(touchDay("2026-12-17", 5), "2026-12-23");
  assertEquals(touchDay("2026-12-17", 8), "2026-12-30");
  assertEquals(addBusinessDays("2026-12-23", 1), "2026-12-28");
});

Deno.test("the first touch is due on the start day", () => {
  const s = nextStep(lead(), [], none, "2026-12-07");
  assertEquals(s.state, "due");
  if (s.state === "due") assertEquals(s.touch.n, 1);
});

Deno.test("call 1 is due the day email 1 goes out", () => {
  assertEquals([...emailTouchesDone(2)], [1, 3]);
  const s = nextStep(
    lead(),
    [],
    { emailsSent: 1, lastEmailAt: "2026-12-07T14:00:00Z", talkedSince: false },
    "2026-12-07",
  );
  assertEquals(s.state, "due");
  if (s.state === "due") {
    assertEquals(s.touch.label, "Call 1");
    assertEquals(s.on, "2026-12-07");
    assertEquals(s.late, false);
  }
});

Deno.test("a missed touch stays due and shows late", () => {
  const s = nextStep(lead(), [], { emailsSent: 1, talkedSince: false }, "2026-12-10");
  assertEquals(s.state, "due");
  if (s.state === "due") assert(s.late);
});

Deno.test("a late email moves every touch after it", () => {
  // email 1 waited for approval and went out Wednesday, two business days late
  const sent1 = { emailsSent: 1, lastEmailAt: "2026-12-09T15:00:00Z", talkedSince: false };
  const call1 = nextStep(lead(), [], sent1, "2026-12-09");
  assertEquals(call1.state, "due");
  if (call1.state === "due") {
    assertEquals(call1.on, "2026-12-09"); // the same day as the email, not late
    assertEquals(call1.late, false);
  }
  // call 1 done Wednesday: email 2 is a business day after email 1 went out, not day 2 of the plan
  const afterCall1 = nextStep(lead(), [mark(2, "2026-12-09T21:30:00Z")], sent1, "2026-12-09");
  assertEquals(afterCall1.state, "upcoming");
  if (afterCall1.state === "upcoming") {
    assertEquals(afterCall1.touch.label, "Email 2");
    assertEquals(afterCall1.on, "2026-12-10");
  }
});

Deno.test("each touch keeps its gap from the one before it as it happened", () => {
  const marked = [mark(2, "2026-12-09T21:30:00Z")];
  // email 2 went out Thursday: call 2 is the next business day
  const sent2 = { emailsSent: 2, lastEmailAt: "2026-12-10T14:00:00Z", talkedSince: false };
  const call2 = nextStep(lead(), marked, sent2, "2026-12-10");
  assertEquals(call2.state === "upcoming" && call2.touch.label, "Call 2");
  assertEquals(call2.state === "upcoming" && call2.on, "2026-12-11");
  // call 2 done Friday: call 3 is Monday
  const marked2 = [...marked, mark(4, "2026-12-11T17:00:00Z")];
  const call3 = nextStep(lead(), marked2, sent2, "2026-12-11");
  assertEquals(call3.state === "upcoming" && call3.touch.label, "Call 3");
  assertEquals(call3.state === "upcoming" && call3.on, "2026-12-14");
  // email 3 follows email 2 by three business days, as the engine sends it (Tue Dec 15)
  const marked3 = [...marked2, mark(6, "2026-12-14T14:00:00Z")];
  const email3 = nextStep(lead(), marked3, sent2, "2026-12-14");
  assertEquals(email3.state === "upcoming" && email3.touch.label, "Email 3");
  assertEquals(email3.state === "upcoming" && email3.on, "2026-12-15");
  // the last call is three business days after email 3 went out (Fri Dec 18)
  const sent3 = { emailsSent: 3, lastEmailAt: "2026-12-15T14:00:00Z", talkedSince: false };
  const last = nextStep(lead(), marked3, sent3, "2026-12-15");
  assertEquals(last.state === "upcoming" && last.touch.label, "Last call");
  assertEquals(last.state === "upcoming" && last.on, "2026-12-18");
});

Deno.test("touches on time keep the planned days", () => {
  // email 1 and call 1 both on Monday; email 2 stays on day 2 (Tuesday)
  const s = nextStep(
    lead(),
    [mark(2, "2026-12-07T21:30:00Z")],
    { emailsSent: 1, lastEmailAt: "2026-12-07T14:00:00Z", talkedSince: false },
    "2026-12-07",
  );
  assertEquals(s.state === "upcoming" && s.on, "2026-12-08");
});

Deno.test("only the latest engine email's day is known", () => {
  const days = doneDays([], {
    emailsSent: 2,
    lastEmailAt: "2026-12-10T14:00:00Z",
    talkedSince: false,
  });
  assertEquals([...days], [[3, "2026-12-10"]]);
  assertEquals(doneDays([], { emailsSent: 0, lastEmailAt: null, talkedSince: false }).size, 0);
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
  const marked = [2, 4, 6, 7].map((touch) => mark(touch, "2026-12-20T00:00:00Z"));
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
  assert(ics.includes("DESCRIPTION:Touch 2 of 7. About 4:30 PM their time."));
});

Deno.test("the feed numbers a touch by its place in the order", () => {
  const call3 = TOUCHES.find((t) => t.label === "Call 3")!;
  const ics = icsFeed(
    [{ leadId: 9, name: "A", touch: call3, on: "2026-12-10", url: "https://getlamp.app/x" }],
    new Date("2026-12-08T12:00:00Z"),
  );
  assert(ics.includes("UID:lamp-followup-9-6@getlamp.app")); // the stored id
  assert(ics.includes("DESCRIPTION:Touch 5 of 7."));
});

Deno.test("a lead with no email skips the email touches", () => {
  const s = nextStep(
    lead(),
    [],
    { emailsSent: 0, talkedSince: false, hasEmail: false },
    "2026-12-07",
  );
  assertEquals(s.state, "due");
  if (s.state === "due") assertEquals(s.touch.n, 2);
});

Deno.test("a reply to the email stops the cadence", () => {
  assertEquals(
    nextStep(lead(), [], { emailsSent: 1, talkedSince: false, repliedSince: true }, "2026-12-08"),
    { state: "stopped", reason: "replied" },
  );
  // no reply, no stop: call 1 from day 1 is still due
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
