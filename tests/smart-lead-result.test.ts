// deno test --node-modules-dir=none tests/smart-lead-result.test.ts
// The result line on the Smart lead card is said out loud after the owner answers the opener's
// question: one sentence, no promises. A merchant with no trade on record gets its line from the
// advance a funder filed, and nobody hears a pitch while their advance is under 90 days old.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { PLAYBOOKS, timingFrom } from "../src/lib/smart-lead.ts";
import {
  ADVANCE_LINES,
  FUNDING,
  RESULT_WORDS,
  TRADE_LINES,
  advanceAge,
  fitText,
  resultLine,
} from "../src/lib/smart-lead-result.ts";

const day = (iso: string) => new Date(`${iso}T12:00:00`);
const today = day("2026-12-09");
const ucc = (date: string) => [{ signal_type: "mca_ucc", signal_date: date }];
/** an advance a funder filed this many days before today */
const filed = (days: number) =>
  ucc(new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10));
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

const LINES = [
  ...Object.entries(TRADE_LINES),
  ...Object.entries(ADVANCE_LINES).map(([k, l]) => [`advance ${k}`, l] as const),
];

Deno.test("every trade has a result line, and no line is for a trade that isn't there", () => {
  assertEquals(Object.keys(TRADE_LINES).sort(), PLAYBOOKS.map((b) => b.key).sort());
});

Deno.test("each line is one sentence a rep can say in one breath, and names what gets it", () => {
  for (const [name, l] of LINES) {
    assert(l.say.endsWith(".") && !/[.?!]\s/.test(l.say), `${name}: one sentence`);
    assert(words(l.say) <= 30, `${name}: runs ${words(l.say)} words`);
    assert(l.fits.length >= 1, `${name}: says what gets it`);
    for (const f of l.fits) assert(f.kind in FUNDING, `${name}: ${f.kind}`);
  }
});

// Said to an owner who didn't ask for the call: nothing may promise approval, amounts, rates, speed or
// how payback works, or put a number on anything.
const PROMISES = [
  /\bloans?\b/i,
  /\bapprov/i,
  /\bguarantee/i,
  /\brates?\b/i,
  /\$|\d|\bpercent/i,
  /\b(pay|paid|pays|paying) (it |you |that |this )?back\b|\brepa(y|id|yment)|\bpayback\b/i,
  /\binterest/i,
  /\bqualif/i,
  /\b(fast|faster|quick|quickly|instant|instantly|today|tomorrow|overnight|same.day|hours?|days?)\b/i,
];

Deno.test("what the rep says out loud promises nothing", () => {
  for (const [name, l] of LINES)
    for (const re of PROMISES) assert(!re.test(l.say), `${name}: "${l.say}" matches ${re}`);
});

Deno.test("no word of it says loan, the card's own words included", () => {
  const all = JSON.stringify({ TRADE_LINES, ADVANCE_LINES, FUNDING, RESULT_WORDS });
  assert(!/\bloans?\b/i.test(all));
});

Deno.test(
  "the advance lines don't let on that Lamp looked them up, or say an offer will come",
  () => {
    for (const [k, l] of Object.entries(ADVANCE_LINES)) {
      assert(l.say.startsWith("If you "), `${k}: opens with "if you"`);
      assert(!/\b(ucc|filed|filing|lien|records?|we saw|noticed|looked)\b/i.test(l.say), k);
      assert(!/\boffers\b|\byou('ll| will) (get|see|receive)\b/i.test(l.say), k);
    }
  },
);

Deno.test("the advance clock matches the card's timing line, day for day", () => {
  for (const days of [0, 1, 89, 90, 91, 269, 270, 271, 400]) {
    assertEquals(advanceAge(filed(days), today), days);
    const note = timingFrom(filed(days), today)[0]!;
    const expected = note.includes("advance is new")
      ? "advance_new"
      : note.includes("half paid down")
        ? "advance_renewal"
        : "advance_old";
    assertEquals(resultLine("general", filed(days), today).key, expected, `${days} days`);
  }
  assertEquals(resultLine("general", filed(89), today).key, "advance_new");
  assertEquals(resultLine("general", filed(90), today).key, "advance_renewal");
  assertEquals(resultLine("general", filed(270), today).key, "advance_renewal");
  assertEquals(resultLine("general", filed(271), today).key, "advance_old");
});

Deno.test("no pitch on this call while an advance is under 90 days old, whatever the trade", () => {
  for (const key of ["general", "contractor", "trucking"]) {
    const r = resultLine(key, filed(30), today);
    assertEquals(r.key, "advance_new");
    assertEquals(r.say, null);
    assertEquals(r.later, ADVANCE_LINES.new.say);
  }
  assertStringIncludes(RESULT_WORDS.notYet, "day 90");
});

Deno.test("no trade on record: the line comes from the advance; a trade keeps its own line", () => {
  assertEquals(resultLine("general", filed(120), today).say, ADVANCE_LINES.renewal.say);
  assertEquals(resultLine("general", filed(400), today).say, ADVANCE_LINES.old.say);
  const contractor = resultLine("contractor", filed(120), today);
  assertEquals(contractor.key, "contractor");
  assertEquals(contractor.say, TRADE_LINES["contractor"]!.say);
  assertEquals(contractor.later, null);
  assertEquals(resultLine("trucking", [], today).say, TRADE_LINES["trucking"]!.say);
  assertEquals(resultLine("general", [], today).say, TRADE_LINES["general"]!.say);
  assertEquals(resultLine("not a trade", null, today).key, "general");
});

Deno.test(
  "the newest filing counts, and an advance with no usable date gets no advance line",
  () => {
    assertEquals(resultLine("general", [...filed(400), ...filed(30)], today).key, "advance_new");
    assertEquals(resultLine("general", [{ signal_type: "mca_ucc" }], today).key, "general");
    assertEquals(resultLine("general", ucc("2027-01-05"), today).key, "general");
    assertEquals(resultLine("general", ucc("not a date"), today).key, "general");
    assertEquals(advanceAge(null, today), null);
  },
);

Deno.test("what gets it reads as Lamp's own names, and dealers aren't offered floor plan", () => {
  assertEquals(Object.keys(FUNDING).length, 7); // the six kinds of funding, and Offer Check
  assertEquals(
    fitText({ kind: "equipment", note: "for a second truck" }),
    "equipment financing for a second truck",
  );
  assertEquals(fitText({ kind: "working_capital" }), "working capital");
  assertEquals(resultLine("used_cars", [], today).careful, TRADE_LINES["used_cars"]!.careful);
  assertStringIncludes(TRADE_LINES["used_cars"]!.careful ?? "", "floor plan");
});
