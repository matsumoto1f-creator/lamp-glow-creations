// deno test --node-modules-dir=none tests/lead-pushback.test.ts
//
// 2026-11-29, Asad: "Yes, build phase 1". What THIS lead will likely push back with, from its own
// records, on the Smart lead card. Every line names the record it came from; no rule fires without one.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { leadPushback, PUSHBACK, type LeadPushback } from "../src/lib/lead-pushback.ts";
import page from "../src/components/staff/engine-leads.tsx" with { type: "text" };

const NOV = new Date("2026-11-29T15:00:00Z");
const JAN = new Date("2027-01-15T15:00:00Z");
const keys = (l: LeadPushback[]) => l.map((p) => p.key);
const ago = (d: number, from = NOV) =>
  new Date(from.getTime() - d * 86_400_000).toISOString().slice(0, 10);
const named = { owner: "Pat Owner" };

Deno.test("a lead with nothing on record gets only the question every owner asks", () => {
  const l = leadPushback({ ...named, signals: [] }, "service", null, NOV);
  assertEquals(keys(l), ["rate"]);
  assertEquals(l[0]!.because, "Almost every owner asks.");
});

Deno.test("an advance: new, halfway, or old, by how long ago a funder filed", () => {
  const at = (d: number) =>
    keys(
      leadPushback(
        { ...named, signals: [{ signal_type: "mca_ucc", signal_date: ago(d) }] },
        "service",
        "ucc",
        NOV,
      ),
    )[0];
  assertEquals(at(30), "just_funded");
  assertEquals(at(89), "just_funded");
  assertEquals(at(90), "has_advance");
  assertEquals(at(270), "has_advance");
  assertEquals(at(400), "bad_last_time");
  const l = leadPushback(
    { ...named, signals: [{ signal_type: "mca_ucc", signal_date: ago(140) }] },
    "service",
    "ucc",
    NOV,
  );
  assertEquals(
    l[0]!.because,
    "A funder filed on them 140 days ago, so it's likely about half paid down.",
  );
});

Deno.test("the newest filing counts, and a future or broken date counts for nothing", () => {
  const l = leadPushback(
    {
      ...named,
      signals: [
        { signal_type: "mca_ucc", signal_date: ago(500) },
        { signal_type: "mca_ucc", signal_date: ago(20) },
      ],
    },
    "service",
    "ucc",
    NOV,
  );
  assertEquals(keys(l)[0], "just_funded");
  assertEquals(
    keys(
      leadPushback(
        { ...named, signals: [{ signal_type: "mca_ucc", signal_date: "2027-06-01" }] },
        "service",
        null,
        NOV,
      ),
    ),
    ["rate"],
  );
  assertEquals(
    keys(
      leadPushback(
        { ...named, signals: [{ signal_type: "mca_ucc", signal_date: "soon" }] },
        "service",
        null,
        NOV,
      ),
    ),
    ["rate"],
  );
});

Deno.test("a fleet hears about factoring and equipment finance", () => {
  for (const l of [
    leadPushback({ ...named, signals: [] }, "service", "fleet", NOV),
    leadPushback({ ...named, signals: [] }, "trucking", null, NOV),
    leadPushback(
      { ...named, signals: [{ signal_type: "fmcsa_established", signal_date: "2015-01-01" }] },
      "service",
      null,
      NOV,
    ),
  ])
    assert(keys(l).includes("factoring"));
});

Deno.test(
  "a permit in the last 45 days means the job is starting; an older one says nothing",
  () => {
    const p = (d: number) =>
      keys(
        leadPushback(
          { ...named, signals: [{ signal_type: "nyc_permit", signal_date: ago(d) }] },
          "contractor",
          "contractor",
          NOV,
        ),
      );
    assert(p(10).includes("deposit"));
    assert(p(45).includes("deposit"));
    assert(!p(46).includes("deposit"));
  },
);

Deno.test("winter slows a cold-winter trade, but not in a warm state or a year-round trade", () => {
  const w = (book: string, state: string, when: Date) =>
    keys(leadPushback({ ...named, state, signals: [] }, book, null, when));
  assert(w("contractor", "NY", JAN).includes("slow_season"));
  assert(!w("contractor", "FL", JAN).includes("slow_season"));
  assert(!w("restaurant", "NY", JAN).includes("slow_season"));
  assert(!w("contractor", "NY", NOV).includes("slow_season"));
});

Deno.test(
  "towing, car washes and landscapers never hear it's slow in winter: it's their busy time",
  () => {
    // their own winter notes: storms, ice and salt bring towing and car washes their biggest days,
    // and landscapers in cold places plow and salt
    const DEC = new Date("2026-12-08T15:00:00Z");
    for (const book of ["towing", "car_wash", "landscaping"])
      for (const when of [DEC, JAN])
        for (const state of ["NJ", "NY", "MI"])
          assert(
            !keys(leadPushback({ ...named, state, signals: [] }, book, null, when)).includes(
              "slow_season",
            ),
            `${book} in ${state}, ${when.toISOString().slice(0, 10)}`,
          );
  },
);

Deno.test("the last call shapes the opening", () => {
  assert(
    keys(leadPushback({ ...named, status: "no_answer" }, "service", null, NOV)).includes(
      "who_is_this",
    ),
  );
  const cb = leadPushback({ ...named, status: "callback" }, "service", null, NOV);
  assertEquals(
    cb.find((p) => p.key === "who_is_this")!.because,
    "They asked for a callback last time.",
  );
  assert(
    !keys(leadPushback({ ...named, status: "new" }, "service", null, NOV)).includes("who_is_this"),
  );
});

Deno.test(
  "no owner's name: expect the front desk; and never offer email to someone who opted out",
  () => {
    const g = leadPushback({ owner: "", signals: [] }, "service", null, NOV);
    assert(keys(g).includes("gatekeeper"));
    assert(g.find((p) => p.key === "gatekeeper")!.you.includes("send the email"));
    const out = leadPushback(
      { owner: null, signals: [{ signal_type: "email_optout", signal_date: ago(3) }] },
      "service",
      null,
      NOV,
    );
    const gk = out.find((p) => p.key === "gatekeeper")!;
    assert(!gk.you.includes("send the email"));
    assert(gk.you.includes("asked Lamp to stop emailing"));
  },
);

Deno.test("their own email reply comes first, quoted and cut to one line", () => {
  const words = "We already work with a funder.\n\nMaybe in the spring, " + "x".repeat(200);
  const l = leadPushback(
    {
      ...named,
      signals: [{ signal_type: "email_reply", signal_date: "2026-11-20", detail: words }],
    },
    "service",
    null,
    NOV,
  );
  assertEquals(l[0]!.key, "their_reply");
  assert(l[0]!.they.startsWith("We already work with a funder. Maybe in the spring,"));
  assert(l[0]!.they.length <= 140 && l[0]!.they.endsWith("…"));
  assertEquals(l[0]!.because, "They replied to a Lamp email on 2026-11-20.");
});

Deno.test("at most three from the records, most specific first, then the rate question", () => {
  const l = leadPushback(
    {
      owner: "",
      status: "callback",
      state: "NY",
      signals: [
        { signal_type: "email_reply", signal_date: "2027-01-10", detail: "Call me later" },
        { signal_type: "mca_ucc", signal_date: ago(30, JAN) },
        { signal_type: "nyc_permit", signal_date: ago(5, JAN) },
      ],
    },
    "contractor",
    "contractor",
    JAN,
  );
  assertEquals(keys(l), ["their_reply", "just_funded", "deposit", "rate"]);
});

Deno.test("every line has words, and none says loan or promises a rate or approval", () => {
  for (const [k, p] of Object.entries(PUSHBACK)) {
    const text = `${p.they} ${p.you} ${p.ask}`;
    assert(!/\bloans?\b/i.test(text), k);
    assert(!/\bguarantee|approved for|you('|’)ll get \$|\d+(\.\d+)?%/i.test(text), k);
    assert(p.you.length > 20 && p.ask.endsWith("?"), k);
    if (k !== "their_reply") assert(p.they.length > 5, k);
  }
  // no answer claims payments shrink when sales do: funders differ
  assert(!/(smaller|less|drop|lower)[^.]*when (sales|business)/i.test(JSON.stringify(PUSHBACK)));
});

Deno.test("the Smart lead card shows the lead's lines above the trade's", () => {
  assert(page.includes("What this lead will likely say"));
  assert(page.includes("data-lead-pushback"));
  assert(page.indexOf("data-lead-pushback") < page.indexOf("might say</p>"));
  assert(page.includes("{ signals: row.signals, status: row.status, state: row.state, owner },"));
});
