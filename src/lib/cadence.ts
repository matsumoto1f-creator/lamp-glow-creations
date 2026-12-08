// My follow-ups (2026-12-08): Asad's seven-touch cadence. Plain functions with no database or
// network, so the tab, the calendar feed and the tests run the same rules.
//
// Asad's account only: the tab shows for the user on the rep seat "asad" and the database refuses
// everyone else (supabase/migrations/20261208120000_asad_follow_up.sql). Nothing here sends.

import { isWeekend, shiftDay } from "./calendar.ts";

export const CADENCE_OWNER = "asad";
export const isCadenceOwner = (repSlug: string | null | undefined) => repSlug === CADENCE_OWNER;

export type TouchKind = "email" | "call";
export type Touch = { n: number; day: number; kind: TouchKind; label: string; hint: string };

/** Seven touches over fifteen business days: three engine emails and four calls. */
export const TOUCHES: readonly Touch[] = [
  {
    n: 1,
    day: 1,
    kind: "email",
    label: "Email 1",
    hint: "The engine's first email, after you approve it.",
  },
  {
    n: 2,
    day: 2,
    kind: "call",
    label: "Call 1",
    hint: "Ask for the owner. No answer: leave a voicemail.",
  },
  {
    n: 3,
    day: 4,
    kind: "email",
    label: "Email 2",
    hint: "Credit score range and monthly deposits.",
  },
  {
    n: 4,
    day: 6,
    kind: "call",
    label: "Call 2",
    hint: "A different time of day than call 1. Voicemail.",
  },
  { n: 5, day: 9, kind: "email", label: "Email 3", hint: "Short, one question." },
  { n: 6, day: 11, kind: "call", label: "Call 3", hint: "Live attempt, then a voicemail." },
  {
    n: 7,
    day: 15,
    kind: "call",
    label: "Last call",
    hint: "Closing your file voicemail. Then cold storage.",
  },
];
export const LAST_DAY = 15;

export type Outcome = "sent" | "voicemail" | "no_answer" | "talked" | "skipped";
export const OUTCOME_LABEL: Record<Outcome, string> = {
  sent: "Sent",
  voicemail: "Voicemail",
  no_answer: "No answer",
  talked: "Talked",
  skipped: "Skipped",
};
export const STOP_LABEL: Record<string, string> = {
  talked: "Talked",
  replied: "Replied",
  do_not_contact: "Do not contact",
  status: "Lead moved on",
  finished: "All 7 done",
  removed: "Taken off",
};

/** Lead statuses that end the cadence on their own. */
const DONE_STATUS = new Set(["qualified", "submitted", "funded", "dead", "do_not_call"]);

/** The business day of a touch: day 1 is the start day (a weekend start rolls to Monday). */
export function touchDay(startedOn: string, day: number): string {
  let d = startedOn;
  while (isWeekend(d)) d = shiftDay(d, 1);
  let left = day - 1;
  while (left > 0) {
    d = shiftDay(d, 1);
    if (!isWeekend(d)) left--;
  }
  return d;
}

export type CadenceLead = {
  id: number;
  status: string;
  started_on: string;
  stopped_at: string | null;
  stop_reason: string | null;
};
export type MarkedTouch = { touch: number; outcome: Outcome; done_at: string };
export type Signals = {
  /** engine emails sent to this lead since it started (follow_up_sent_emails) */
  emailsSent: number;
  /** a real conversation logged on this lead since it started */
  talkedSince: boolean;
  /** false when the lead has no email address: its email touches are skipped */
  hasEmail?: boolean;
  /** a reply to Lamp's email from this lead's address since it started (follow_up_stops) */
  repliedSince?: boolean;
  /** another lead with the same email or phone is marked do-not-call (follow_up_stops) */
  doNotContact?: boolean;
};

/** One row of follow_up_stops / follow_up_stop_signals: only leads with a signal come back. */
export type StopSignal = {
  engine_lead_id: number;
  replied_at: string | null;
  do_not_contact: boolean | null;
};

/** The reply and do-not-contact signals by lead, ready to spread into Signals. */
export function stopSignals(
  rows: readonly StopSignal[],
): Map<number, Pick<Signals, "repliedSince" | "doNotContact">> {
  return new Map(
    rows.map((r) => [
      r.engine_lead_id,
      { repliedSince: !!r.replied_at, doNotContact: r.do_not_contact === true },
    ]),
  );
}

/** The error codes for a database function that doesn't exist yet (its SQL step hasn't been run). */
export const missingFunction = (code: string | undefined) =>
  code === "PGRST202" || code === "42883";

export type Step =
  | { state: "due"; touch: Touch; on: string; late: boolean }
  | { state: "upcoming"; touch: Touch; on: string }
  | { state: "stopped"; reason: string };

/** Which email touches the engine has already covered: the first `sent` email touches are done. */
export function emailTouchesDone(sent: number): Set<number> {
  const done = new Set<number>();
  for (const t of TOUCHES.filter((x) => x.kind === "email").slice(0, Math.max(0, sent)))
    done.add(t.n);
  return done;
}

/** Why the cadence should stop now, or null. A stop already recorded wins. */
export function stopReason(
  l: CadenceLead,
  marked: readonly MarkedTouch[],
  s: Signals,
): string | null {
  if (l.stopped_at) return l.stop_reason ?? "removed";
  if (l.status === "do_not_call" || s.doNotContact) return "do_not_contact";
  if (DONE_STATUS.has(l.status)) return "status";
  if (s.talkedSince || marked.some((m) => m.outcome === "talked")) return "talked";
  if (s.repliedSince) return "replied";
  return null;
}

/** The lead's next step on a given New York day. */
export function nextStep(
  l: CadenceLead,
  marked: readonly MarkedTouch[],
  s: Signals,
  today: string,
): Step {
  const why = stopReason(l, marked, s);
  if (why) return { state: "stopped", reason: why };
  const done = new Set(marked.map((m) => m.touch));
  for (const n of emailTouchesDone(s.hasEmail === false ? TOUCHES.length : s.emailsSent))
    done.add(n);
  const next = TOUCHES.find((t) => !done.has(t.n));
  if (!next) return { state: "stopped", reason: "finished" };
  const on = touchDay(l.started_on, next.day);
  if (on <= today) return { state: "due", touch: next, on, late: on < today };
  return { state: "upcoming", touch: next, on };
}

/** How many new leads a day the calls can carry: each lead takes four call attempts. */
export const callsPerLead = TOUCHES.filter((t) => t.kind === "call").length;
export const leadsPerDay = (callsPerDay: number) => Math.floor(callsPerDay / callsPerLead);

// ---------- calendar feed (iCalendar) ----------

const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export type FeedItem = { leadId: number; name: string; touch: Touch; on: string; url: string };

/** An all-day event per due or upcoming touch. Google Calendar subscribes to this text. */
export function icsFeed(items: readonly FeedItem[], stamp: Date): string {
  const dt = stamp
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lamp//My follow-ups//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Lamp follow-ups",
  ];
  for (const i of items) {
    const d = i.on.replace(/-/g, "");
    const next = shiftDay(i.on, 1).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:lamp-followup-${i.leadId}-${i.touch.n}@getlamp.app`,
      `DTSTAMP:${dt}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(`${i.touch.label}: ${i.name}`)}`,
      `DESCRIPTION:${esc(`Touch ${i.touch.n} of 7. ${i.touch.hint}\n${i.url}`)}`,
      `URL:${i.url}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
