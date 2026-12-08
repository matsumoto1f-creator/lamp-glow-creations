// My follow-ups (2026-12-08): Asad's seven-touch cadence. Plain functions with no database or
// network, so the tab, the calendar feed and the tests run the same rules.
//
// Asad's account only: the tab shows for the user on the rep seat "asad" and the database refuses
// everyone else (supabase/migrations/20261208120000_asad_follow_up.sql). Nothing here sends.
//
// The days are his 7-touch standard for every campaign (2026-12-08, "Yes, apply it"; vault page
// "Outreach — 7 Touches by Email and Call + Compliance"): three engine emails and four calls over
// eight business days, counted from the day email 1 actually went out. Business days skip weekends,
// federal holidays, Dec 24 and Dec 31 (holidays.ts), and a touch that happens late moves the ones
// after it, keeping the gap between them. The engine times its emails the same way.

import { nyDay, shiftDay } from "./calendar.ts";
import { isOffDay } from "./holidays.ts";

export const CADENCE_OWNER = "asad";
export const isCadenceOwner = (repSlug: string | null | undefined) => repSlug === CADENCE_OWNER;

export type TouchKind = "email" | "call";
/** n is the touch's stored id (follow_up_touches.touch), kept from the first version so marks made
 * then still mean the same touch; the order of TOUCHES is the order they happen. */
export type Touch = { n: number; day: number; kind: TouchKind; label: string; hint: string };

/** Seven touches over eight business days: three engine emails and four calls, in the order they happen. */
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
    day: 1,
    kind: "call",
    label: "Call 1",
    hint: "About 4:30 PM their time. Ask for the owner. No answer: leave a voicemail. No other call for 24 hours.",
  },
  {
    n: 3,
    day: 2,
    kind: "email",
    label: "Email 2",
    hint: "The engine's one question: does $50,000 or more a month go into the account?",
  },
  {
    n: 4,
    day: 3,
    kind: "call",
    label: "Call 2",
    hint: "Midday, a different time of day than call 1. No voicemail.",
  },
  { n: 6, day: 4, kind: "call", label: "Call 3", hint: "Morning. No voicemail." },
  {
    n: 5,
    day: 5,
    kind: "email",
    label: "Email 3",
    hint: "The engine's last email: should I stop writing?",
  },
  {
    n: 7,
    day: 8,
    kind: "call",
    label: "Last call",
    hint: "A short last voicemail. Then the lead stops.",
  },
];
export const LAST_DAY = 8;

/** Where a touch falls in the order, 1 to 7 ("Touch 5 of 7"). */
export const touchOrder = (t: Touch) => TOUCHES.findIndex((x) => x.n === t.n) + 1;

/** "email and call day 1, email day 2, call day 3, call day 4, email day 5, last call day 8" */
export function planWords(): string {
  const byDay = new Map<number, string[]>();
  for (const t of TOUCHES)
    byDay.set(t.day, [...(byDay.get(t.day) ?? []), t.n === 7 ? "last call" : t.kind]);
  return [...byDay].map(([day, kinds]) => `${kinds.join(" and ")} day ${day}`).join(", ");
}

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

/** The business day n business days after a day (an off day first rolls to the next business day). */
export function addBusinessDays(day: string, n: number): string {
  let d = day;
  while (isOffDay(d)) d = shiftDay(d, 1);
  let left = n;
  while (left > 0) {
    d = shiftDay(d, 1);
    if (!isOffDay(d)) left--;
  }
  return d;
}

/** The business day of a touch as planned from the start: day 1 is the start day (an off-day start
 * rolls to the next business day). */
export function touchDay(startedOn: string, day: number): string {
  return addBusinessDays(startedOn, day - 1);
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
  /** when the latest of those went out (follow_up_sent_emails.last_sent_at) */
  lastEmailAt?: string | null;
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

/** The New York day each done touch happened, where it is known: a marked touch's time, and the
 * latest engine email's send time (the earlier emails' times aren't kept). */
export function doneDays(marked: readonly MarkedTouch[], s: Signals): Map<number, string> {
  const days = new Map<number, string>();
  for (const m of marked) {
    const t = Date.parse(m.done_at);
    if (!Number.isNaN(t)) days.set(m.touch, nyDay(t));
  }
  const emails = TOUCHES.filter((t) => t.kind === "email");
  const latest = emails[Math.min(s.emailsSent, emails.length) - 1];
  const sentAt = s.lastEmailAt ? Date.parse(s.lastEmailAt) : NaN;
  if (latest && !Number.isNaN(sentAt)) days.set(latest.n, nyDay(sentAt));
  return days;
}

/** When a touch is due: its planned day from the start, or later when the touch it follows
 * happened late, keeping the gap between them. An email follows the email before it (the engine
 * times it that way); a call follows the latest touch before it whose day is known. */
export function dueDay(startedOn: string, next: Touch, known: ReadonlyMap<number, string>): string {
  const planned = touchDay(startedOn, next.day);
  const at = TOUCHES.findIndex((t) => t.n === next.n);
  for (let i = at - 1; i >= 0; i--) {
    const prev = TOUCHES[i]!;
    if (next.kind === "email" && prev.kind !== "email") continue;
    const when = known.get(prev.n);
    if (!when) continue;
    const moved = addBusinessDays(when, next.day - prev.day);
    return moved > planned ? moved : planned;
  }
  return planned;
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
  const on = dueDay(l.started_on, next, doneDays(marked, s));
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
      `DESCRIPTION:${esc(`Touch ${touchOrder(i.touch)} of ${TOUCHES.length}. ${i.touch.hint}\n${i.url}`)}`,
      `URL:${i.url}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
