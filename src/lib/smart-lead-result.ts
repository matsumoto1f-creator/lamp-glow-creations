// Smart leads: the result line. After the owner answers the opener's question, the rep says in one
// sentence what owners in that trade use Lamp for and what it gets them, and the card shows which of
// Lamp's kinds of funding gets it (Asad, 2026-12-09: "I want there to be the result pitch based on
// industry type. What result can we get them with what we have here?").
//
// A merchant with no trade on record, known from an advance a funder filed, gets its line from that
// record instead, by the filing's age: 90 to 270 days is the renewal window, older is the next time
// they need it. Any lead whose newest advance is under 90 days old gets no pitch on this call, only a
// line for the call back near day 90, as the card's timing line already says. The advance lines say
// "if you have one": the owner is never told Lamp looked up the filing, and none says an offer will
// come.
//
// Written lines, not a model, like the rest of the card. Rep-facing copy, meant for Stevie to edit:
// all the words are in this file. Never the word "loan" (an MCA is a purchase of future
// receivables). Never promise approval, amounts, rates, speed or how payback works.

import type { SmartSignal } from "./smart-lead.ts";

/** What Lamp has: its six kinds of funding, in the site's words, and Offer Check (free). */
export const FUNDING = {
  working_capital: "working capital",
  term: "term financing",
  line_of_credit: "line of credit",
  equipment: "equipment financing",
  factoring: "invoice factoring",
  sba: "SBA financing",
  offer_check: "Offer Check",
} as const;

export type FundingKey = keyof typeof FUNDING;

/** one thing Lamp has that gets the result, and what it's for when that's worth showing */
export type Fit = { kind: FundingKey; note?: string };

export type Line = {
  /** one sentence, said out loud after the owner answers the opener's question */
  say: string;
  /** what Lamp has that gets it */
  fits: Fit[];
  /** a caution for the rep, never said out loud */
  careful?: string;
};

/** The line for each trade, by playbook key (src/lib/smart-lead.ts). */
export const TRADE_LINES: Record<string, Line> = {
  contractor: {
    say: "Contractors use it to buy materials and pay the crew on the next job while they wait on the last one, so they can say yes to more work.",
    fits: [
      { kind: "working_capital" },
      { kind: "equipment", note: "for a second truck" },
      { kind: "factoring", note: "on unpaid invoices" },
    ],
  },
  trucking: {
    say: "Carriers use it so a repair or an insurance bill doesn't park a truck while they wait on broker pay, and so they can take the next load.",
    fits: [
      { kind: "factoring", note: "on delivered loads" },
      { kind: "equipment", note: "for another truck or trailer" },
      { kind: "working_capital" },
    ],
  },
  auto_repair: {
    say: "Shops use it to buy the lift or the tools newer cars need, so that work stays in their bays instead of going to the dealer.",
    fits: [{ kind: "equipment" }, { kind: "working_capital", note: "for parts" }],
  },
  used_cars: {
    say: "Dealers use it to buy more of the cars that sell fastest when they come up at auction, so the lot stays full.",
    fits: [{ kind: "working_capital" }],
    careful: "Lamp doesn't list floor plan financing, so don't offer it.",
  },
  towing: {
    say: "Towers use it to fix a truck or add one, so calls don't go to someone else while motor clubs and insurers pay.",
    fits: [{ kind: "equipment" }, { kind: "working_capital" }],
  },
  restaurant: {
    say: "Restaurants use it to fix or replace a cooler or an oven without emptying the register, and to carry payroll through the slow months.",
    fits: [{ kind: "equipment" }, { kind: "working_capital" }],
  },
  hotel: {
    say: "Hotels use it to fix up rooms while it's quiet, so every room can be sold when the busy season comes.",
    fits: [
      { kind: "working_capital" },
      { kind: "term" },
      { kind: "sba", note: "for a big renovation" },
    ],
  },
  retail: {
    say: "Stores use it to be fully stocked before their busy season, so they don't run out while the customers are there.",
    fits: [{ kind: "working_capital" }, { kind: "line_of_credit" }],
  },
  jewelry: {
    say: "Jewelers use it to keep the case full for the holidays and engagement season, when a big part of the year's sales happen.",
    fits: [{ kind: "working_capital" }, { kind: "line_of_credit" }],
  },
  car_wash: {
    say: "Washes use it to keep the tunnel running and to grow their monthly members, so a rainy week hurts less.",
    fits: [{ kind: "equipment" }, { kind: "working_capital" }],
  },
  landscaping: {
    say: "Landscapers use it to get the trucks, mowers and crew ready before the season starts paying.",
    fits: [{ kind: "equipment" }, { kind: "working_capital" }],
  },
  scrap: {
    say: "Yards use it to buy more metal when the price is right, instead of passing on loads while they wait on the mill.",
    fits: [{ kind: "working_capital" }, { kind: "equipment", note: "for a baler or trucks" }],
  },
  service: {
    say: "Service businesses use it to keep payroll steady while customers pay, and to add a van or a tech when the schedule fills up.",
    fits: [
      { kind: "working_capital" },
      { kind: "line_of_credit" },
      { kind: "equipment", note: "for a van" },
    ],
  },
  storage: {
    say: "Operators use it to add units or fix up the property before the spring moving season.",
    fits: [{ kind: "term" }, { kind: "sba" }, { kind: "working_capital" }],
  },
  general: {
    say: "Owners use it to get through a slow stretch without falling behind on payroll and bills, or to say yes to something that grows the business.",
    fits: [{ kind: "working_capital" }, { kind: "line_of_credit" }],
  },
};

const OFFER_CHECK: Fit[] = [
  { kind: "offer_check", note: "first, then the network's offers, if any, side by side" },
];

/** For an advance on record, by the age of the newest filing. */
export const ADVANCE_LINES = {
  /** under 90 days: never said on this call; the line for the call back near day 90 */
  new: {
    say: "If you have an advance coming up for renewal, we can show you what other funders would do, side by side, before you sign.",
    fits: OFFER_CHECK,
  },
  /** 90 to 270 days, no trade on record: when owners renew, add to it or switch funders */
  renewal: {
    say: "If you have an advance now, we can show you what it really costs, and what other funders would do before you renew.",
    fits: OFFER_CHECK,
  },
  /** older, no trade on record: probably paid off or renewed */
  old: {
    say: "If you need it again, one application goes to several funders, and you see whatever they offer side by side before you decide.",
    fits: [{ kind: "working_capital" }],
  },
} satisfies Record<string, Line>;

/** The card's own words around the line. */
export const RESULT_WORDS = {
  heading: "After they answer",
  has: "Lamp has for it:",
  notYet:
    "No pitch on this call: their advance is new. Ask how it's going, and at the call back near day 90 say:",
};

export type ResultLine = {
  /** a playbook key, or advance_new, advance_renewal or advance_old */
  key: string;
  /** what to say on this call; null when it's too soon to pitch */
  say: string | null;
  /** when it's too soon: the line for the call back */
  later: string | null;
  fits: Fit[];
  careful?: string;
};

/** "equipment financing for a second truck" */
export const fitText = (f: Fit) => (f.note ? `${FUNDING[f.kind]} ${f.note}` : FUNDING[f.kind]);

// The same newest filing and day count as timingFrom in src/lib/smart-lead.ts, so the line and the
// card's timing note always agree (tests/smart-lead-result.test.ts holds them together).
const daysBetween = (from: string, to: Date) => {
  const t = Date.parse(`${from.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(t) ? Math.floor((to.getTime() - t) / 86_400_000) : null;
};

/** Days since a funder last filed on them; null when there's no advance on record or no usable date. */
export function advanceAge(signals: unknown, today: Date): number | null {
  if (!Array.isArray(signals)) return null;
  const newest = (signals as SmartSignal[])
    .filter(
      (s) =>
        s &&
        typeof s === "object" &&
        s.signal_type === "mca_ucc" &&
        typeof s.signal_date === "string",
    )
    .sort((a, b) => String(b.signal_date).localeCompare(String(a.signal_date)))[0];
  const d = newest?.signal_date ? daysBetween(newest.signal_date, today) : null;
  return d !== null && d >= 0 ? d : null;
}

/**
 * The result line for one lead. An advance under 90 days old: no pitch on this call, whatever the
 * trade, only the line for the call back. No trade on record and an older advance: the line from that
 * record. Everyone else: their trade's line (the general one when the trade isn't known).
 */
export function resultLine(bookKey: string, signals: unknown, today: Date): ResultLine {
  const age = advanceAge(signals, today);
  if (age !== null && age < 90)
    return {
      key: "advance_new",
      say: null,
      later: ADVANCE_LINES.new.say,
      fits: ADVANCE_LINES.new.fits,
    };
  const trade = TRADE_LINES[bookKey];
  if (age !== null && (!trade || bookKey === "general")) {
    const line = age <= 270 ? ADVANCE_LINES.renewal : ADVANCE_LINES.old;
    return {
      key: age <= 270 ? "advance_renewal" : "advance_old",
      say: line.say,
      later: null,
      fits: line.fits,
    };
  }
  const line = trade ?? TRADE_LINES["general"]!;
  return {
    key: trade ? bookKey : "general",
    say: line.say,
    later: null,
    fits: line.fits,
    ...(line.careful ? { careful: line.careful } : {}),
  };
}
