// What THIS lead will likely push back with on the call, and why we expect it (Asad, 2026-11-29:
// "Yes, build phase 1", after a reel showed a sales skill that writes an objection playbook per
// prospect). The Smart lead card already has two pushback lines per trade, the same for every
// contractor; these come from the lead's own records: an advance a funder filed, a fleet
// registration, a fresh permit, the season, the last call, a missing owner name, their email reply.
//
// Written rules, not a model, like the rest of the card: the same lead always gets the same lines,
// nothing is made up about the business, and it costs nothing. Every line names the record it came
// from ("because").
//
// Rep-facing copy, meant for Stevie to edit: all the words are in PUSHBACK below. Never the word
// "loan" (an MCA is a purchase of future receivables). Never promise approval, amounts, rates or
// how payback works: funders differ, so no answer here says payments shrink when sales do.

import { seasonOf, warmWinter, type SmartSignal } from "./smart-lead.ts";

export type LeadPushback = {
  key: PushbackKey;
  /** what the owner is likely to say */
  they: string;
  /** the record behind it, in plain words */
  because: string;
  /** a short answer */
  you: string;
  /** one question that keeps the call going */
  ask: string;
};

export type PushbackKey =
  | "just_funded"
  | "has_advance"
  | "bad_last_time"
  | "factoring"
  | "deposit"
  | "slow_season"
  | "gatekeeper"
  | "who_is_this"
  | "their_reply"
  | "rate";

/** The words, one place. {d} is a number of days. */
export const PUSHBACK: Record<PushbackKey, Omit<LeadPushback, "key" | "because">> = {
  just_funded: {
    they: "I just took one.",
    you: "Then don't add to it. Find out how it's going and when it's about half paid down: that's when owners look again.",
    ask: "How's the payback fitting with your sales so far? When would it make sense to check back?",
  },
  has_advance: {
    they: "I already have an advance.",
    you: "Most owners look again around the halfway point, to renew, add to it or move to a better offer. Lamp lays the offers side by side in dollars.",
    ask: "What does your payback look like now, and what would you change about it?",
  },
  bad_last_time: {
    they: "My last one was rough.",
    you: "Let them tell you what went wrong before you say anything. Then: Lamp shows every offer side by side in dollars, what you get and what you pay back, so nothing surprises you.",
    ask: "What would you need to see this time to feel good about it?",
  },
  factoring: {
    they: "I factor my invoices, or I finance the trucks.",
    you: "Those cover loads and equipment. This is for the costs in between: fuel, repairs, insurance down payments, a driver's pay before the broker pays.",
    ask: "When a truck goes down or insurance comes due, where does that money come from today?",
  },
  deposit: {
    they: "My customer pays a deposit.",
    you: "A deposit rarely carries materials and the crew for the whole job. This covers the gap between the deposit and the next draw.",
    ask: "How is this job's draw schedule set up, and what do you carry before the next payment?",
  },
  slow_season: {
    they: "It's slow right now. I don't want payments now.",
    you: "Fair. Ask how slow and for how long. If payments wouldn't fit the slow months, don't push: set a callback for when the work picks up.",
    ask: "When does work usually pick back up for you, so I can call you then?",
  },
  gatekeeper: {
    they: "Just send me an email.",
    you: "Ask for the owner by role, and send the email from this lead's own buttons while they're still on the line, so it's there when the owner looks.",
    ask: "Who handles the money side, the owner? What's the best way to reach them directly?",
  },
  who_is_this: {
    they: "Who is this again?",
    you: "Open with the last contact: when you called and what you said you'd do. Keep it short.",
    ask: "Is now still a bad time, or do you have two minutes?",
  },
  their_reply: {
    they: "",
    you: "They already told you what's on their mind. Start there before anything else.",
    ask: "You wrote back to us. What made you reply?",
  },
  rate: {
    they: "What's the rate?",
    you: "Never quote a rate or promise approval. The cost depends on the file and the funder; Lamp brings back real offers and shows them side by side in dollars.",
    ask: "What would make an offer worth it for you, in dollars back and what you'd pay?",
  },
};

/**
 * Trades whose work slows in a cold winter, going by their own winter notes in smart-lead.ts. Not
 * towing or car washes: storms, ice and salt make winter their busiest stretch. Not landscaping
 * either: in cold places winter is plowing and salting season.
 */
const SLOW_WINTER = new Set(["contractor"]);
/** lines from this lead's records; "what's the rate?" always follows them */
const MAX_SPECIFIC = 3;

const daysBetween = (from: string, to: Date) => {
  const t = Date.parse(`${from.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(t) ? Math.floor((to.getTime() - t) / 86_400_000) : null;
};

const list = (signals: unknown): SmartSignal[] =>
  Array.isArray(signals)
    ? (signals as SmartSignal[]).filter((s) => s && typeof s === "object")
    : [];

const newest = (signals: SmartSignal[], type: string) =>
  signals
    .filter((s) => s.signal_type === type && typeof s.signal_date === "string")
    .sort((a, b) => String(b.signal_date).localeCompare(String(a.signal_date)))[0];

/** The first 140 characters of their reply, on one line. */
const excerpt = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 140 ? `${t.slice(0, 139).trimEnd()}…` : t;
};

const item = (key: PushbackKey, because: string, they?: string): LeadPushback => ({
  key,
  because,
  ...PUSHBACK[key],
  ...(they ? { they } : {}),
});

/**
 * The likely pushbacks for this lead: up to three from its own records, most specific first, then
 * "what's the rate?", which every owner asks. `book` is the Smart lead
 * playbook key ("contractor", "trucking"...), `owner` the name we'd ask for (empty when unknown).
 */
export function leadPushback(
  lead: {
    signals?: unknown;
    status?: string | null;
    state?: string | null;
    owner?: string | null;
  },
  book: string,
  type: string | null,
  today: Date,
): LeadPushback[] {
  const signals = list(lead.signals);
  const out: LeadPushback[] = [];

  // their own words come first: an email reply that isn't an opt-out
  const reply = newest(signals, "email_reply");
  if (reply && typeof reply.detail === "string" && reply.detail.trim()) {
    out.push(
      item(
        "their_reply",
        `They replied to a Lamp email${reply.signal_date ? ` on ${reply.signal_date.slice(0, 10)}` : ""}.`,
        excerpt(reply.detail),
      ),
    );
  }

  // an advance a funder filed (UCC-1)
  const ucc = newest(signals, "mca_ucc");
  const d = ucc?.signal_date ? daysBetween(ucc.signal_date, today) : null;
  if (d !== null && d >= 0) {
    const ago = `A funder filed on them ${d} days ago`;
    if (d < 90) out.push(item("just_funded", `${ago}: the advance is new.`));
    else if (d <= 270)
      out.push(item("has_advance", `${ago}, so it's likely about half paid down.`));
    else out.push(item("bad_last_time", `${ago}: they've been through an advance before.`));
  }

  // a trucking company: factoring and equipment finance are everywhere in that trade
  if (type === "fleet" || book === "trucking" || newest(signals, "fmcsa_established")) {
    out.push(
      item("factoring", "They run trucks, and most fleets already factor or finance equipment."),
    );
  }

  // a building permit in the last 45 days: the job is starting
  const permit = newest(signals, "nyc_permit") ?? newest(signals, "permit");
  const pd = permit?.signal_date ? daysBetween(permit.signal_date, today) : null;
  if (pd !== null && pd >= 0 && pd <= 45) {
    out.push(item("deposit", `They pulled a building permit ${pd} days ago: the job is starting.`));
  }

  // a cold-winter trade in the cold months
  if (seasonOf(today) === "winter" && SLOW_WINTER.has(book) && !warmWinter(lead.state)) {
    out.push(item("slow_season", "It's winter, and their trade slows down in the cold."));
  }

  // the last call: nobody picked up, or they asked to be called back
  if (lead.status === "no_answer" || lead.status === "callback") {
    out.push(
      item(
        "who_is_this",
        lead.status === "callback"
          ? "They asked for a callback last time."
          : "The last call went unanswered.",
      ),
    );
  }

  // no owner's name: the call likely lands on the front desk
  if (!(lead.owner ?? "").trim()) {
    const g = item(
      "gatekeeper",
      "We don't have the owner's name, so you'll likely reach the front desk.",
    );
    // they asked Lamp to stop emailing: don't offer one
    if (newest(signals, "email_optout"))
      g.you = "Ask for the owner by role. Don't offer an email: they asked Lamp to stop emailing.";
    out.push(g);
  }

  // one of each, most specific first, then the question every owner asks
  const seen = new Set<PushbackKey>();
  const specific = out.filter((p) => !seen.has(p.key) && seen.add(p.key)).slice(0, MAX_SPECIFIC);
  return [...specific, item("rate", "Almost every owner asks.")];
}
