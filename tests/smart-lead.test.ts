// deno test --node-modules-dir=none tests/smart-lead.test.ts
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import {
  PLAYBOOKS,
  playbookFor,
  seasonNote,
  seasonOf,
  smartLead,
  timingFrom,
  warmWinter,
} from "../src/lib/smart-lead.ts";

const day = (iso: string) => new Date(`${iso}T12:00:00`);

Deno.test("playbook: the engine's industry text picks the trade", () => {
  assertEquals(playbookFor("home improvement contractor", null).key, "contractor");
  assertEquals(playbookFor("Home Improvement Contractor", null).key, "contractor");
  assertEquals(playbookFor("Construction Labor Provider", null).key, "contractor");
  assertEquals(playbookFor("trucking", null).key, "trucking");
  assertEquals(playbookFor("auto repair", null).key, "auto_repair");
  assertEquals(playbookFor("Secondhand Dealer - Auto", null).key, "used_cars");
  assertEquals(playbookFor("Tow Truck Company", null).key, "towing");
  assertEquals(playbookFor("restaurant", null).key, "restaurant");
  assertEquals(playbookFor("Hotel", null).key, "hotel");
  assertEquals(playbookFor("Electronics Store", null).key, "retail");
  assertEquals(playbookFor("Fine Jewelry", null).key, "jewelry");
  assertEquals(playbookFor("Car Wash", null).key, "car_wash");
  assertEquals(playbookFor("Scrap Metal Processor", null).key, "scrap");
  assertEquals(playbookFor("Self-Storage Facility", null).key, "storage");
  assertEquals(playbookFor("Industrial Laundry", null).key, "service");
  assertEquals(playbookFor("landscaping", null).key, "landscaping");
});

Deno.test("playbook: a parking garage isn't a repair shop", () => {
  assertEquals(playbookFor("Garage & Parking Lot", "auto").key, "general");
});

Deno.test("playbook: no industry falls back to the lead type, then general", () => {
  assertEquals(playbookFor("", "fleet").key, "trucking");
  assertEquals(playbookFor(null, "contractor").key, "contractor");
  assertEquals(playbookFor(null, "auto").key, "auto_repair");
  assertEquals(playbookFor(null, "ucc").key, "general");
  assertEquals(playbookFor(null, null).key, "general");
});

Deno.test("seasons follow the month", () => {
  assertEquals(seasonOf(day("2026-12-05")), "winter");
  assertEquals(seasonOf(day("2026-02-28")), "winter");
  assertEquals(seasonOf(day("2026-03-01")), "spring");
  assertEquals(seasonOf(day("2026-07-04")), "summer");
  assertEquals(seasonOf(day("2026-11-09")), "fall");
});

Deno.test("winter reads differently where it doesn't freeze", () => {
  const book = playbookFor("contractor", null);
  assert(warmWinter("fl") && !warmWinter("NJ") && !warmWinter(null));
  const north = seasonNote(book, day("2027-01-10"), "NJ");
  const south = seasonNote(book, day("2027-01-10"), "FL");
  assertStringIncludes(north.now, "cold");
  assert(north.now !== south.now);
  // a playbook without a warm-winter line keeps its winter line everywhere
  const hotel = playbookFor("Hotel", null);
  assertEquals(seasonNote(hotel, day("2027-01-10"), "FL"), hotel.seasons.winter);
});

Deno.test("a jeweler in November hears about the holidays", () => {
  const s = smartLead(
    { industry: "Fine Jewelry", city: "Newark", state: "NJ", owner: "Maria Test", signals: [] },
    null,
    day("2026-11-09"),
  );
  assertEquals(s.month, "November");
  assertStringIncludes(s.now.now, "holidays");
  assertStringIncludes(s.opener, "Hi Maria,");
  assertStringIncludes(s.opener, "jewelers around Newark");
  assertEquals(s.level.n, 1);
});

Deno.test("a merchant with an advance on record starts at level 2", () => {
  const s = smartLead(
    { industry: "", signals: [{ signal_type: "mca_ucc", signal_date: "2026-06-01" }] },
    "ucc",
    day("2026-11-09"),
  );
  assertEquals(s.level.n, 2);
  assertStringIncludes(s.opener, "Hi, this is");
});

Deno.test("timing: the UCC clock, from new to renewal window to old", () => {
  const ucc = (d: string) => [{ signal_type: "mca_ucc", signal_date: d }];
  const today = day("2026-11-09");
  assertStringIncludes(timingFrom(ucc("2026-10-20"), today)[0]!, "advance is new");
  assertStringIncludes(timingFrom(ucc("2026-06-01"), today)[0]!, "half paid down");
  assertStringIncludes(timingFrom(ucc("2025-09-01"), today)[0]!, "paid off or renewed");
});

Deno.test("timing: a fresh permit is a reason to call now, an old one isn't", () => {
  const today = day("2026-11-09");
  const fresh = timingFrom(
    [
      {
        signal_type: "nyc_permit",
        signal_date: "2026-11-01",
        detail: "$56,000 estimated; Plumbing",
      },
    ],
    today,
  );
  assertStringIncludes(fresh[0]!, "8 days ago ($56,000 estimated; Plumbing)");
  assertEquals(timingFrom([{ signal_type: "nyc_permit", signal_date: "2026-06-01" }], today), []);
  assertEquals(timingFrom(null, today), []);
});

// Funders differ, and many advances take a fixed daily or weekly debit, so nothing the rep says may
// describe how payback works (src/lib/lead-pushback.ts, header). These match the ways it was said:
// paid back from sales, a share of what comes in, busy weeks pay more, not a fixed bill.
const PAYBACK_HOW = [
  /\b(paid|pays?|paying) (it )?back (as|from|out of|through|over)\b/i,
  /\bpayments? (follow|come out|come from|shrink|flex|go (up|down))/i,
  /\b(share|cut|percent(age)?) of (your|the|daily|each|what)\b/i,
  /\b(busy|slow|rainy|sunny|good|bad) (days?|weeks?|months?) (pay|take)s?\b/i,
  /\bfixed (daily |weekly |monthly )?(bill|payment|debit)s?\b/i,
  /\bfollows? (your |the )?sales\b/i,
];
const saysHowPaybackWorks = (text: string) => PAYBACK_HOW.some((re) => re.test(text));

Deno.test("no pushback answer or level move says how payback works", () => {
  const said: string[] = [];
  for (const b of PLAYBOOKS)
    for (const p of b.pushback) if (saysHowPaybackWorks(p.you)) said.push(`${b.key}: ${p.you}`);
  // the card's levels: no advance on record starts at 1, an advance on record at 2
  const levels = [[], [{ signal_type: "mca_ucc", signal_date: "2026-06-01" }]].map(
    (signals) => smartLead({ signals }, "ucc", day("2026-11-09")).level,
  );
  assertEquals(
    levels.map((l) => l.n),
    [1, 2],
  );
  for (const l of levels) if (saysHowPaybackWorks(l.move)) said.push(`level ${l.n}: ${l.move}`);
  assertEquals(said, []);
});

Deno.test(
  "the payback check catches the answers it replaced, and lets Lamp's own line through",
  () => {
    // the words on the card until 2026-12-08
    for (const old of [
      "That gap is what this covers, and it's paid back out of the deposits coming in.",
      "It's an advance against money your customers already owe you, paid back as those payments come in, not a fixed bill every month.",
      "For a lift or a hire, this is paid back from the jobs it brings in, not on a fixed monthly bill.",
      "That's why this is paid back as a share of what comes in. Busy weeks pay more, slow weeks less.",
      "That's exactly why payments come out as a small share of daily card sales: a slow day takes less, a busy day more.",
      "The rooms you fix now are the ones that book at a better rate when it's busy. This is paid back from that revenue.",
      "That's why payments follow your sales: rainy weeks pay less, sunny weeks more.",
      "They know how it works. Show how fast it funds and how it's paid back from sales, and what's different from last time.",
    ])
      assert(saysHowPaybackWorks(old), old);
    for (const fine of [
      "Lamp brings back real offers and shows them side by side in dollars: what you get and what you pay back.",
      "A funder filed on them 140 days ago, so it's likely about half paid down.",
      "This carries you from the first payroll to the first payments.",
      "This covers everything else, like a repair or an insurance payment.",
    ])
      assert(!saysHowPaybackWorks(fine), fine);
  },
);

Deno.test("no playbook says loan, and every one is complete", () => {
  for (const b of PLAYBOOKS) {
    const all = JSON.stringify(b);
    assert(!/\bloans?\b/i.test(all), `${b.key} says loan`);
    assert(b.uses.length >= 2 && b.language.length >= 3 && b.pushback.length >= 1, b.key);
    for (const s of ["winter", "spring", "summer", "fall"] as const)
      assert(b.seasons[s].now && b.seasons[s].use, `${b.key} ${s}`);
  }
});
