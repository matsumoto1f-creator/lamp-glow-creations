// deno test --node-modules-dir=none tests/smart-lead-opener.test.ts
// The Smart lead opener is said out loud on a cold call: who's calling, what Lamp does, one plain
// line about the owner's season, and one question about their business.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { PLAYBOOKS, type SeasonNote, smartLead } from "../src/lib/smart-lead.ts";

const day = (iso: string) => new Date(`${iso}T12:00:00`);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

// Every note a lead can get: four seasons per trade, plus the warm-winter one where a trade has it.
// A note is heard in a warm state unless it's the cold winter of a trade with a warm version.
const NOTES = PLAYBOOKS.flatMap((b) => {
  const seasons = (["winter", "spring", "summer", "fall"] as const).map((s) => ({
    name: `${b.key} ${s}`,
    note: b.seasons[s],
    heardInWarmStates: s !== "winter" || !b.warmWinter,
  }));
  return b.warmWinter
    ? [...seasons, { name: `${b.key} warm winter`, note: b.warmWinter, heardInWarmStates: true }]
    : seasons;
});

// an industry the engine sends for each trade (playbookFor is tested in smart-lead.test.ts)
const INDUSTRY: Record<string, string> = {
  contractor: "Home Improvement Contractor",
  trucking: "trucking",
  auto_repair: "auto repair",
  used_cars: "Secondhand Dealer - Auto",
  towing: "Tow Truck Company",
  restaurant: "restaurant",
  hotel: "Hotel",
  retail: "Electronics Store",
  jewelry: "Fine Jewelry",
  car_wash: "Car Wash",
  landscaping: "landscaping",
  scrap: "Scrap Metal Processor",
  service: "Industrial Laundry",
  storage: "Self-Storage Facility",
  general: "",
};

Deno.test("every season note has one line to say and one question to ask", () => {
  assertEquals(NOTES.length, 65);
  for (const { name, note } of NOTES) {
    assert(note.say.endsWith(".") && !/[.?!]\s/.test(note.say), `${name}: say is one sentence`);
    assert(note.ask.endsWith("?") && !/[.?!]\s/.test(note.ask), `${name}: ask is one question`);
    assert(words(note.say) <= 22, `${name}: say runs ${words(note.say)} words`);
    assert(words(note.ask) <= 13, `${name}: ask runs ${words(note.ask)} words`);
  }
});

// The rep says these to an owner who didn't ask for the call: nothing in them may offer money, promise
// approval, amounts or rates, say how payback works, or ask "are you interested".
const PROMISES = [
  /\bloans?\b/i,
  /\bapprov/i,
  /\bguarantee/i,
  /\brates?\b/i,
  /\$|\d+ ?%|\bpercent/i,
  /\b(pay|paid|pays|paying) (it |you |that |this )?back\b|\brepa(y|id|yment)|\bpayback\b/i,
  /\binterest/i,
  /\bqualif/i,
];

Deno.test("what the rep says out loud promises nothing", () => {
  for (const { name, note } of NOTES)
    for (const line of [note.say, note.ask])
      for (const re of PROMISES) assert(!re.test(line), `${name}: "${line}" matches ${re}`);
});

Deno.test("no season note says how it's paid back", () => {
  const paidBack = PROMISES[5]!;
  for (const { name, note } of NOTES)
    for (const line of [note.now, note.use]) assert(!paidBack.test(line), `${name}: ${line}`);
});

Deno.test("lines heard in warm states don't talk about snow, ice or cold", () => {
  const coldWeather =
    /\b(snow|ice|icy|salt(ing)?|plow(s|ing)?|freez\w*|cold|storms?|sleet|blizzards?)\b/i;
  for (const { name, note, heardInWarmStates } of NOTES)
    if (heardInWarmStates)
      for (const line of [note.say, note.ask])
        assert(!coldWeather.test(line), `${name}: "${line}" is said in Florida too`);
});

Deno.test("spoken lines stay true on every day of their season", () => {
  const relative =
    /\b(since|today|tonight|yesterday|tomorrow|this (week|month)|last (week|month|year)|next (week|month)|so far|already)\b/i;
  for (const { name, note } of NOTES)
    for (const line of [note.say, note.ask]) assert(!relative.test(line), `${name}: "${line}"`);
});

Deno.test("the opener: who's calling, what Lamp does, the season line, one question", () => {
  const dates = ["2027-01-10", "2027-04-10", "2027-07-10", "2027-10-10"];
  for (const b of PLAYBOOKS) {
    for (const [date, state] of [...dates.map((d) => [d, "NJ"]), ["2027-01-10", "FL"]]) {
      const s = smartLead(
        { industry: INDUSTRY[b.key], city: "Elizabeth", state, owner: "Dave Test", signals: [] },
        null,
        day(date!),
      );
      assertEquals(s.book.key, b.key);
      const top = `Hi Dave, this is [your name] with Lamp. We help ${b.plural} find working capital, and I'm calling a few around Elizabeth today. `;
      assertEquals(s.opener, `${top}${s.now.say} ${s.now.ask}`, `${b.key} ${date} ${state}`);
      // the rep's own note is for reading, not for saying
      assert(!s.opener.includes(s.now.now), `${b.key} ${date} reads the note aloud`);
      // what Lamp does is said within about six seconds: 17 words at an easy 2.9 words a second
      const upToCapital = s.opener.slice(0, s.opener.indexOf("working capital") + 15);
      const n = words(upToCapital.replace("[your name]", "Sam"));
      assert(n <= 17, `${b.key}: "working capital" comes at word ${n}`);
    }
  }
});

Deno.test("with no name or town, the opener still reads right", () => {
  const s = smartLead({ industry: "trucking", signals: [] }, null, day("2027-01-10"));
  assertEquals(
    s.opener,
    `Hi, this is [your name] with Lamp. We help trucking companies find working capital. ${s.now.say} ${s.now.ask}`,
  );
});

// The five openers Asad approved on the pathway map (2026-12-08), word for word.
Deno.test("the five approved openers, word for word", () => {
  const dec8 = day("2026-12-08");
  const cases: [Parameters<typeof smartLead>[0], string | null, string][] = [
    [
      { industry: null, city: "Westminster", state: "CO", owner: null, signals: [] },
      null,
      "Hi, this is [your name] with Lamp. We help business owners find working capital, and I'm calling a few around Westminster today. January and February are slow for a lot of businesses, but the bills keep coming. How's cash flow looking for you over the next couple of months?",
    ],
    [
      { industry: "Home Improvement Contractor", city: "Edison", state: "NJ", owner: "Dave Test" },
      "contractor",
      "Hi Dave, this is [your name] with Lamp. We help contractors find working capital, and I'm calling a few around Edison today. Winter's slow for a lot of crews, and it's hard to keep good people on the payroll until spring. How's work looking for your crew this winter?",
    ],
    [
      { industry: null, city: "Elizabeth", state: "NJ", owner: null },
      "fleet",
      "Hi, this is [your name] with Lamp. We help trucking companies find working capital, and I'm calling a few around Elizabeth today. Freight usually slows down in January and February, and winter's hard on the trucks. How are loads looking for you this winter?",
    ],
    [
      { industry: "auto repair", city: "Paterson", state: "NJ", owner: "Rosa Test" },
      "auto",
      "Hi Rosa, this is [your name] with Lamp. We help auto shops find working capital, and I'm calling a few around Paterson today. Winter brings in battery and tire work, but many customers hold off on big repairs until their tax refund comes in. How busy are your bays this winter?",
    ],
    [
      { industry: "Home Improvement Contractor", city: "Tampa", state: "FL", owner: "Luis Test" },
      "contractor",
      "Hi Luis, this is [your name] with Lamp. We help contractors find working capital, and I'm calling a few around Tampa today. Winter's usually a busy season where you are, and a lot of customers don't pay until the job's done. How's your schedule looking for the next couple of months?",
    ],
  ];
  for (const [lead, type, want] of cases) assertEquals(smartLead(lead, type, dec8).opener, want);
});

Deno.test("a lead with an advance on record hears the same opener", () => {
  const today = day("2026-12-08");
  const lead = { industry: "restaurant", city: "Newark", state: "NJ", owner: "Ana Test" };
  const fresh = smartLead(
    { ...lead, signals: [{ signal_type: "mca_ucc", signal_date: "2026-11-20" }] },
    null,
    today,
  );
  assertEquals(fresh.level.n, 2);
  assertStringIncludes(fresh.timing[0]!, "advance is new");
  assertEquals(fresh.opener, smartLead({ ...lead, signals: [] }, null, today).opener);
});
