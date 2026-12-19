import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, Clock, ShieldCheck } from "lucide-react";
import { AMOUNT_OPTIONS } from "@/lib/apply";
import { cn } from "@/lib/utils";
import { startDeck } from "@/lib/deck";
import { conversion } from "@/lib/conversions";
import { seo } from "@/lib/site";
import { btnGhost, btnPrimary, PageShell, SiteFooter } from "@/components/site/layout";
import { FAQS, FaqList } from "@/components/site/faq";
import { LampOrb } from "@/components/site/lamp-orb";
import { NeonSign, type NeonPoster } from "@/components/site/neon-sign";
import { FUNDED_TYPES, MOTTO, PRODUCTS, TRACK_RECORD } from "@/content/home";

/**
 * The home page, rebuilt 2026-12-18 around the lamp (Stevie's noon review, Asad's final plan):
 * written for business owners; investors, funders and hires have /partners.
 * One idea runs through it: Lamp turns the light on in business funding. The sign strikes on by
 * itself as the page opens, the amount picker sits under it, and every later section lights up as
 * it arrives (rules draw like a tube striking, headings brighten), ending fully lit.
 * Kept from the live site: the amount picker, the sample offers side by side, the payback
 * calculator, short product cards. Motion lives in styles.css (lx-*), so it costs no script.
 */
const POSTER: NeonPoster = {
  wide: "/images/lamp-wall-wide.webp",
  tall: "/images/lamp-wall-tall.webp",
};

export const Route = createFileRoute("/")({
  head: () => {
    const base = seo({
      path: "/",
      title: "Lamp — One application, everything funding.",
      description:
        "Business funding for owner-operators across the U.S.: working capital, SBA financing, lines of credit, term financing and business credit cards. One application, every offer side by side in dollars. Checking doesn't affect your credit.",
    });
    return {
      ...base,
      links: [
        ...base.links,
        {
          rel: "preload",
          as: "image",
          href: POSTER.wide,
          media: "(min-aspect-ratio: 1/1)",
          fetchPriority: "high",
        },
        {
          rel: "preload",
          as: "image",
          href: POSTER.tall,
          media: "(max-aspect-ratio: 1/1)",
          fetchPriority: "high",
        },
      ],
    };
  },
  component: Index,
});

function Index() {
  // The page is a deck of full-screen panels, not a scroll (src/lib/deck.ts, styles.css "Deck").
  // Without script it stays a plain page with every section on it.
  const deck = useRef<HTMLDivElement>(null);
  useEffect(() => (deck.current ? startDeck(deck.current) : undefined), []);
  return (
    <PageShell tone="night" className="lx-wall" footer={false}>
      {/* The wall the sign hangs on runs behind every panel (Asad, 2026-12-18). */}
      <div ref={deck} className="lx-deck">
        <Slide title="Lamp" hero>
          <Hero />
        </Slide>
        <Slide title="Businesses we've funded">
          <Funded />
        </Slide>
        <Slide title="How it works">
          <SideBySide />
        </Slide>
        <Slide title="Products">
          <Products />
        </Slide>
        <Slide title="Payback calculator">
          <OfferExplainer />
        </Slide>
        <Slide title="Who it's for">
          <Ready />
        </Slide>
        <Slide title="Questions">
          <FaqPreview />
        </Slide>
        <Slide title="Check your options" end>
          <FinalCta />
          <SiteFooter />
        </Slide>
      </div>
    </PageShell>
  );
}

/** One full-screen panel of the deck, on its own stretch of the brick wall. */
function Slide({
  title,
  hero,
  end,
  children,
}: {
  title: string;
  hero?: boolean;
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn("lx-slide", hero ? "lx-slide-hero" : "lx-wall-run", end && "lx-slide-end")}
      data-title={title}
    >
      <div className="lx-slide-in">{children}</div>
    </div>
  );
}

/** The neon tube that hangs in the seam above a scene, and the pool of light it throws on the brick. */
function SceneLight() {
  return (
    <span aria-hidden="true" className="lx-scene-light">
      <span className="lx-tube" />
    </span>
  );
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// About 21 business days and 52/12 weeks in a month.
const paymentsIn = (months: number, freq: "daily" | "weekly") =>
  freq === "daily" ? Math.round(months * 21) : Math.round((months * 52) / 12);

const glass = "ll-glass rounded-[1.4rem]";
const mono = "font-mono text-[0.68rem] font-medium uppercase tracking-[0.13em] text-dim";

/** "[02] Label", the page's index system. */
function Label({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="lx-label">
      <span className="text-leaf-hi">[{n}]</span> {children}
    </p>
  );
}

/** Section heading: a sans line and an editorial serif line that brightens as the light reaches it. */
function SectionHead({
  n,
  label,
  title,
  accent,
  body,
  className,
}: {
  n: string;
  label: string;
  title: string;
  accent: string;
  body?: string;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <Label n={n}>{label}</Label>
      <h2 className="lx-reveal mt-5 font-display text-[2.1rem] font-bold leading-[1.02] tracking-[-0.035em] sm:text-[3.4rem]">
        {title}{" "}
        <em className="lx-brighten font-serif font-normal italic tracking-[-0.02em] text-leaf-hi">
          {accent}
        </em>
      </h2>
      {body && <p className="lx-reveal mt-5 text-lg leading-relaxed text-mist">{body}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function Hero() {
  const copy = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const el = copy.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBottom(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <section className="lx-hero" aria-labelledby="hero-title">
      <div className="lx-hero-out absolute inset-0">
        <NeonSign
          text="LAMP"
          poster={POSTER}
          insetBottom={bottom}
          className="absolute inset-0"
          switchClassName="bottom-auto top-5"
        />
      </div>
      <div className="lx-scrim" />
      <div ref={copy} className="absolute inset-x-0 bottom-0 z-[3]">
        <div className="mx-auto max-w-6xl px-5 pb-12 sm:px-6 sm:pb-16">
          <p className="lx-label rise rounded-full bg-black/55 px-3.5 py-2 text-mist ring-1 ring-white/10 backdrop-blur-sm">
            <span className="lx-dot" /> {MOTTO}
          </p>
          <h1
            id="hero-title"
            className="rise mt-4 max-w-[13ch] font-serif text-[3.1rem] font-normal leading-[0.95] tracking-[-0.035em] [animation-delay:60ms] sm:text-[5rem] lg:text-[6.4rem]"
          >
            Funding to grow <em className="italic text-leaf-hi">your business.</em>
          </h1>
          <p className="rise mt-5 max-w-xl text-[1.08rem] leading-relaxed text-mist [animation-delay:120ms] sm:text-xl">
            Working capital, SBA, lines of credit, term financing and business credit cards. One
            application, and every offer laid out side by side, in dollars.
          </p>
          <div className="rise mt-7 max-w-3xl [animation-delay:180ms]">
            <p className="font-display text-[0.98rem] font-semibold">
              How much are you looking for?
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
              {AMOUNT_OPTIONS.map((o) => (
                <Link
                  key={o.id}
                  to="/check"
                  search={{ amount: o.id }}
                  onClick={() => conversion("apply_click", { from: "home-hero" })}
                  className="lx-choice grid min-h-12 place-items-center rounded-xl px-2 text-center text-[0.93rem] font-semibold"
                >
                  {o.label}
                </Link>
              ))}
              <Link
                to="/check"
                onClick={() => conversion("apply_click", { from: "home-hero" })}
                className="grid min-h-12 place-items-center rounded-xl bg-leaf px-2 text-center text-[0.93rem] font-semibold text-ink transition hover:brightness-110"
              >
                Not sure yet
              </Link>
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-mist">
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-leaf" /> Doesn't affect your credit
              </li>
              <li className="flex items-center gap-1.5">
                <BadgeCheck className="size-4 text-leaf" /> No cost to check
              </li>
              <li className="flex items-center gap-1.5">
                <Clock className="size-4 text-leaf" /> About a minute
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function Funded() {
  return (
    <section
      id="funded"
      className="lx-scene relative"
      style={{ "--lx-seam": "2.75rem" } as CSSProperties}
    >
      <SceneLight />
      <div className="lx-pad mx-auto max-w-6xl px-5 pb-24 pt-20 sm:px-6 sm:pb-32 sm:pt-28">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <Label n="01">Track record</Label>
            {TRACK_RECORD && (
              <h2 className="lx-reveal mt-6 font-serif text-[2.3rem] font-normal leading-[1.04] tracking-[-0.025em] sm:text-[3.9rem]">
                Our team has helped businesses raise over{" "}
                <em className="lx-brighten italic text-leaf-hi">{TRACK_RECORD}.</em>
              </h2>
            )}
          </div>
          <p className="lx-reveal text-lg leading-relaxed text-mist">
            Now that experience works for owner-operators: one application, a network of funders,
            and plain terms. These are the kinds of businesses Lamp has funded. Names stay private.
          </p>
        </div>
        <div className="lx-rule mt-12" />
        <ul
          className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Businesses Lamp has funded"
        >
          {FUNDED_TYPES.map((t, i) => (
            <li
              key={t}
              className="flex items-baseline gap-4 border-b border-white/10 py-4 pr-4 lx-reveal"
            >
              <span className="lx-index">{String(i + 1).padStart(2, "0")}</span>
              <span className="font-display text-[1.08rem] font-semibold">{t}</span>
              <span className="ml-auto lx-index text-leaf-hi">Funded</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const SAMPLE_AMOUNT = 50_000;
const SAMPLE_OFFERS = [
  { name: "Funder A", factor: 1.28, months: 12, freq: "daily" },
  { name: "Funder B", factor: 1.22, months: 9, freq: "weekly" },
  { name: "Funder C", factor: 1.35, months: 18, freq: "weekly" },
] as const;

function OfferSheet() {
  const [picked, setPicked] = useState(1);
  const o = SAMPLE_OFFERS[picked] ?? SAMPLE_OFFERS[1];
  const payback = SAMPLE_AMOUNT * o.factor;
  const payment = payback / paymentsIn(o.months, o.freq);

  return (
    <div className={cn(glass, "p-5 sm:p-6")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-[1.05rem] font-bold">Your offers, side by side</p>
          <p className="text-sm text-dim">
            {usd(SAMPLE_AMOUNT)} requested · {SAMPLE_OFFERS.length} offers back
          </p>
        </div>
        <span className="rounded-full px-2.5 py-1.5 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-dim ring-1 ring-white/12">
          Example
        </span>
      </div>

      <div className="mt-5 grid gap-2" role="radiogroup" aria-label="Sample offers">
        {SAMPLE_OFFERS.map((x, i) => {
          const on = i === picked;
          return (
            <button
              key={x.name}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(i)}
              className={cn(
                "grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl px-4 py-3 text-left ring-1 transition",
                on ? "bg-leaf/10 ring-2 ring-leaf" : "bg-white/5 ring-white/10 hover:ring-white/25",
              )}
            >
              <span>
                <span className="block font-display text-[0.95rem] font-semibold">{x.name}</span>
                <span className="block text-sm text-dim">
                  {x.months} months · {x.freq} payments
                </span>
              </span>
              <span className="text-right">
                <span className="block font-mono text-xl font-semibold tabular-nums tracking-tight">
                  {x.factor.toFixed(2)}
                </span>
                <span className="block font-mono text-[0.6rem] font-medium uppercase tracking-[0.14em] text-dim">
                  factor
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 rounded-xl bg-ink px-4 py-4 ring-1 ring-white/5">
        <p className="font-mono text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-leaf">
          What {o.name} means in dollars
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <div>
            <dt className="text-xs text-dim">You get</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums tracking-tight">
              {usd(SAMPLE_AMOUNT)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-dim">You pay back</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums tracking-tight">
              {usd(payback)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-dim">Each {o.freq === "daily" ? "weekday" : "week"}</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums tracking-tight">
              {usd(payment)}
            </dd>
          </div>
        </dl>
      </div>
      <p className="mt-4 text-[0.8rem] leading-relaxed text-dim">
        Sample terms for illustration. Real offers depend on your business and the funder's review.
      </p>
    </div>
  );
}

function SideBySide() {
  const steps = [
    [
      "Answer a few questions",
      "How much, what for, and a little about the business. About a minute.",
    ],
    [
      "We shop your file",
      "Add three months of bank statements. We take your file to our network of funders, usually the same day.",
    ],
    [
      "You choose",
      "Payment, length and total payback for each offer, line by line. Say no to all of them and nothing happens.",
    ],
  ] as const;
  return (
    <section
      id="how-it-works"
      className="lx-scene relative mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32"
    >
      <SceneLight />
      <div className="grid items-start gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
        <div>
          <SectionHead
            n="02"
            label="How it works"
            title="Every offer, side by side."
            accent="In dollars."
            body="No single product to push. Lamp brings back what funders will actually do and lays it out so you can compare in a minute."
          />
          <ol className="mt-10">
            {steps.map(([t, b], i) => (
              <li
                key={t}
                className="lx-reveal grid grid-cols-[auto_1fr] gap-5 border-t border-white/10 py-5"
              >
                <span className="font-serif text-3xl italic leading-none text-leaf-hi">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-display text-lg font-bold tracking-[-0.01em]">
                    {t}
                  </span>
                  <span className="mt-1 block text-mist">{b}</span>
                </span>
              </li>
            ))}
          </ol>
          <Link to="/how-it-works" className={cn(btnGhost, "mt-4")}>
            The full walkthrough <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="lx-reveal lg:sticky lg:top-24">
          <OfferSheet />
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function Products() {
  return (
    <section
      id="options"
      className="lx-scene relative mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32"
    >
      <SceneLight />
      <SectionHead
        n="03"
        label="Products"
        title="One application,"
        accent="everything funding."
        body="Five kinds of funding from one application. We show you which fit your business, and what each one costs."
      />
      <div className="lx-rule mt-12" />
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {PRODUCTS.map((p, i) => (
          <li key={p.name} className="lx-reveal">
            <Link
              to="/funding-options"
              className={cn(
                glass,
                "ll-lift group flex h-full flex-col gap-3 p-5 transition hover:ring-1 hover:ring-leaf/60",
              )}
            >
              <span className="lx-index">{String(i + 1).padStart(2, "0")}</span>
              <span className="font-display text-[1.12rem] font-bold leading-tight tracking-[-0.015em]">
                {p.name}
              </span>
              <span className="text-[0.95rem] leading-relaxed text-mist">{p.short}</span>
              <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-semibold text-leaf-hi">
                How it works{" "}
                <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          to="/check"
          onClick={() => conversion("apply_click", { from: "home-products" })}
          className={btnPrimary}
        >
          See what fits my business <ArrowRight className="size-4" />
        </Link>
        <Link to="/funding-options" className={btnGhost}>
          Compare all funding options
        </Link>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function OfferExplainer() {
  const [amount, setAmount] = useState(50_000);
  const [factor, setFactor] = useState(1.25);
  const [months, setMonths] = useState(9);
  const [freq, setFreq] = useState<"daily" | "weekly">("weekly");
  const payback = amount * factor;
  const each = payback / paymentsIn(months, freq);
  const share = 1 / factor;
  const ring = 2 * Math.PI * 42;

  return (
    <section className="lx-scene relative mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32">
      <SceneLight />
      <SectionHead
        n="04"
        label="Payback calculator"
        title="Factor rates,"
        accent="in plain dollars."
        body="Many offers are priced with a factor rate, not an interest rate. Multiply it by the amount and you get the total you'll pay back. We show you these same numbers on every real offer."
      />
      <div className="mt-12 grid gap-4 lg:grid-cols-2">
        <div className={cn(glass, "p-6 sm:p-7")}>
          <Range
            id="calc-amount"
            label="Amount"
            value={usd(amount)}
            min={10_000}
            max={250_000}
            step={5_000}
            current={amount}
            onChange={setAmount}
            ends={["$10k", "$250k"]}
          />
          <Range
            id="calc-factor"
            label="Factor rate"
            value={factor.toFixed(2)}
            min={1.1}
            max={1.5}
            step={0.01}
            current={factor}
            onChange={setFactor}
            ends={["1.10", "1.50"]}
          />
          <Range
            id="calc-term"
            label="Term"
            value={`${months} months`}
            min={3}
            max={24}
            step={1}
            current={months}
            onChange={setMonths}
            ends={["3 mo", "24 mo"]}
          />
          <div
            className="mt-5 inline-flex rounded-full bg-white/5 p-1 ring-1 ring-white/10"
            role="group"
            aria-label="Payment frequency"
          >
            {(["daily", "weekly"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={freq === f}
                onClick={() => setFreq(f)}
                className={cn(
                  "rounded-full px-4 py-2 font-display text-sm font-semibold capitalize transition",
                  freq === f ? "bg-leaf text-ink" : "text-mist hover:text-paper",
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className={cn(glass, "p-6 sm:p-7")}>
          <div className="grid items-center gap-7 sm:grid-cols-[auto_1fr]">
            <div className="relative mx-auto size-40" aria-hidden="true">
              <svg viewBox="0 0 100 100" className="size-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  strokeWidth="14"
                  className="stroke-white/25"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  strokeWidth="14"
                  strokeLinecap="round"
                  className="stroke-leaf transition-[stroke-dasharray] duration-500"
                  strokeDasharray={`${(ring * share).toFixed(1)} ${ring.toFixed(1)}`}
                />
              </svg>
              <div className="absolute inset-0 grid place-content-center text-center">
                <span className="font-mono text-2xl font-semibold tracking-tight">
                  {Math.round(share * 100)}%
                </span>
                <span className="mt-1 font-mono text-[0.58rem] uppercase leading-tight tracking-[0.12em] text-dim">
                  of payback
                  <br />
                  is your money
                </span>
              </div>
            </div>
            <dl>
              <Stat label="You receive" value={usd(amount)} />
              <Stat label="Total payback" value={usd(payback)} accent />
              <Stat label="Cost of the money" value={usd(payback - amount)} />
              <Stat
                label={freq === "daily" ? "About per weekday" : "About per week"}
                value={usd(each)}
              />
            </dl>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-dim">
            Illustration only. Real offers vary by funder and may include fees, which we'll always
            show you in writing.
          </p>
          <Link
            to="/offer-check"
            className="mt-3 inline-flex items-center gap-1.5 font-semibold text-leaf-hi underline-offset-4 hover:underline"
          >
            Already have an offer? Check what it really costs <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Range(props: {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  current: number;
  onChange: (n: number) => void;
  ends: [string, string];
}) {
  const pct = ((props.current - props.min) / (props.max - props.min)) * 100;
  return (
    <div className="mt-5 first:mt-0">
      <label htmlFor={props.id} className="flex items-baseline justify-between">
        <span className="text-mist">{props.label}</span>
        <span className="font-mono text-xl font-semibold tabular-nums tracking-tight">
          {props.value}
        </span>
      </label>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.current}
        onChange={(e) => props.onChange(Number(e.target.value))}
        style={{ "--p": `${pct}%` } as CSSProperties}
        className="ll-range mt-2"
      />
      <div className="flex justify-between font-mono text-[0.7rem] text-dim">
        <span>{props.ends[0]}</span>
        <span>{props.ends[1]}</span>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-white/10 py-3 last:border-0",
        accent && "-mx-3 my-1 rounded-xl border-0 bg-ink px-3",
      )}
    >
      <dt className="text-mist">{label}</dt>
      <dd
        className={cn(
          "font-mono text-lg font-semibold tabular-nums tracking-tight",
          accent && "text-leaf-hi",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function Ready() {
  return (
    <section
      id="who-its-for"
      className="lx-scene relative mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32"
    >
      <SceneLight />
      <div className="grid items-start gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <SectionHead
          n="05"
          label="Who it's for"
          title="Built for the people who"
          accent="run the place."
          body="Owner-operators anywhere in the U.S. If you open the doors in the morning and do the books at night, this is for you."
        />
        <div className={cn(glass, "lx-reveal p-6 sm:p-7")}>
          <h3 className="font-display text-xl font-bold tracking-[-0.02em]">What you'll need</h3>
          <ul className="mb-6 mt-5 grid gap-3">
            {[
              "Three months of business bank statements",
              "Six months or more in business",
              "A photo of your driver's license",
              "Your business name and EIN",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-mist">
                <BadgeCheck className="mt-0.5 size-5 shrink-0 text-leaf" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <Link
            to="/check"
            onClick={() => conversion("apply_click", { from: "home-ready" })}
            className={btnPrimary}
          >
            Check my options <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function FaqPreview() {
  return (
    <section className="lx-scene relative mx-auto grid max-w-6xl gap-10 px-5 pb-24 sm:px-6 sm:pb-32 lg:grid-cols-[0.8fr_1.2fr]">
      <SceneLight />
      <div>
        <SectionHead
          n="06"
          label="Questions"
          title="Straight"
          accent="answers."
          body="The questions owners ask us most. Don't see yours?"
        />
        <Link to="/faq" className={cn(btnGhost, "mt-7")}>
          All questions <ArrowRight className="size-4" />
        </Link>
      </div>
      <FaqList items={FAQS.slice(0, 5)} dark />
    </section>
  );
}

function FinalCta() {
  return (
    <section
      className="lx-scene lx-fin px-5 py-28 text-center sm:px-6 sm:py-40"
      style={{ "--lx-seam": "1.5rem" } as CSSProperties}
    >
      <SceneLight />
      <LampOrb className="mx-auto size-16" />
      <h2 className="lx-reveal mx-auto mt-6 max-w-[14ch] font-serif text-[2.6rem] font-normal leading-[1] tracking-[-0.03em] sm:text-7xl">
        See what your business <em className="italic text-leaf-hi">qualifies for.</em>
      </h2>
      <p className="mx-auto mt-5 max-w-md text-lg text-mist">
        A few questions, about a minute, and no effect on your credit.
      </p>
      <Link
        to="/check"
        onClick={() => conversion("apply_click", { from: "home-final" })}
        className={cn(btnPrimary, "mt-9 px-8 py-4 text-base")}
      >
        Check my options <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}
