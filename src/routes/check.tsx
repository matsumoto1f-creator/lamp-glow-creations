import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { seo } from "@/lib/site";
import {
  carriedSearch,
  estimate,
  labelFor,
  money,
  QUESTIONS,
  quickFromParams,
  type ChoiceKey,
  type Fit,
} from "@/lib/apply";
import { conversion } from "@/lib/conversions";
import { PageShell, btnPrimary, btnGhost } from "@/components/site/layout";
import { ContactGate, seedWebsiteStart } from "@/components/application/link-application";
import { PRODUCTS } from "@/content/home";

/**
 * Offer Check (Stevie, 12-18 call): a business answers a few quick questions and sees what it
 * might be offered, and every finished check is saved as a lead. The questions are the
 * application's own (src/lib/apply.ts), the lead is saved by the application's own contact screen
 * through POST /api/application/start (no new server code), and the range is the same rough
 * estimate the application shows, labelled as an estimate, never an offer. Afterwards this browser
 * is left where the application's contact screen would leave it, so /application carries on from
 * the long form.
 *
 * The idea on the page: each answer turns the lamp up a little; the estimate is the lamp fully on.
 */
export const Route = createFileRoute("/check")({
  validateSearch: (s: Record<string, unknown>) => carriedSearch(s),
  head: () =>
    seo({
      path: "/check",
      title: "Offer Check: see what your business could get — Lamp",
      description:
        "Answer seven quick questions and see an estimated funding range for your business, with the kinds of funding that often fit. Free, about a minute, and checking doesn't affect your credit.",
    }),
  component: CheckPage,
});

type Quick = Partial<Record<ChoiceKey, string>>;
type Contact = { first: string; last: string; business: string; phone: string; email: string };

const SHORT: Record<ChoiceKey, string> = {
  amount: "Looking for",
  purpose: "For",
  revenue: "Monthly deposits",
  tib: "In business",
  credit: "Credit, your guess",
  industry: "Industry",
  timeline: "Needed",
};

/** Which of Stevie's five products tend to fit, from the rough fit. Never a promise. */
function likelyProducts(fit: Fit, q: Quick): string[] {
  const seasoned = q.tib === "2-5y" || q.tib === "5y-plus";
  const goodCredit = q.credit === "650-699" || q.credit === "700-plus";
  if (fit === "limited") return ["Working capital"];
  const out = ["Working capital", "Line of credit", "Term financing", "Business credit cards"];
  if (seasoned && goodCredit) out.splice(1, 0, "SBA financing");
  return out;
}

function CheckPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const first = useMemo(() => quickFromParams(search), [search]);
  const [quick, setQuick] = useState<Quick>(first);
  const firstOpen = QUESTIONS.findIndex((q) => !first[q.key]);
  const [step, setStep] = useState(firstOpen === -1 ? QUESTIONS.length : firstOpen);
  const [contact, setContact] = useState<Contact | null>(null);
  const started = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const answered = QUESTIONS.filter((q) => quick[q.key]).length;
  const lit = contact ? 1 : answered / (QUESTIONS.length + 1);
  const est = estimate(quick);
  const q = QUESTIONS[step];

  const choose = (key: ChoiceKey, id: string) => {
    if (!started.current) {
      started.current = true;
      conversion("offer_check_started", { form: "check" });
    }
    setQuick((p) => ({ ...p, [key]: id }));
    window.setTimeout(() => setStep((n) => Math.min(n + 1, QUESTIONS.length)), 160);
  };

  // keep the active question in view on phones, where the file panel sits above it
  useEffect(() => {
    if (step === 0 && !contact) return;
    const el = stageRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6)
      el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step, contact]);

  return (
    <PageShell tone="night">
      <section className="mx-auto max-w-6xl px-5 pb-24 pt-12 sm:px-6 sm:pt-20">
        <p className="lx-label">
          <span className="lx-dot" /> Offer Check · free · about a minute
        </p>
        <h1 className="mt-5 max-w-[15ch] font-serif text-[2.7rem] font-normal leading-[1] tracking-[-0.03em] sm:text-7xl">
          See what your business could get.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-mist">
          Seven quick questions, then your estimated range and the kinds of funding that often fit.
          Checking doesn&apos;t affect your credit.
        </p>

        <div className="mt-12 grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div ref={stageRef} className="min-w-0 scroll-mt-24">
            {contact && est ? (
              <Result
                quick={quick}
                contact={contact}
                low={est.low}
                high={est.high}
                fit={est.fit}
                onContinue={() => {
                  conversion("apply_click", { from: "check" });
                  void navigate({ to: "/application" });
                }}
              />
            ) : q ? (
              <div className="ll-glass rounded-[1.6rem] p-6 sm:p-9" key={q.key}>
                <div className="flex items-center justify-between gap-3">
                  <span className="lx-label">
                    {String(step + 1).padStart(2, "0")} /{" "}
                    {String(QUESTIONS.length).padStart(2, "0")}
                  </span>
                  {step > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep((n) => Math.max(0, n - 1))}
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-mist hover:text-paper"
                    >
                      <ArrowLeft className="size-3.5" /> Back
                    </button>
                  )}
                </div>
                <h2 className="lx-in mt-4 font-display text-2xl font-bold tracking-[-0.02em] sm:text-[2rem]">
                  {q.title}
                </h2>
                {q.subtitle && <p className="mt-2 text-mist">{q.subtitle}</p>}
                <div
                  role="radiogroup"
                  aria-label={q.title}
                  className="mt-7 grid gap-2.5 sm:grid-cols-2"
                >
                  {q.options.map((o) => {
                    const on = quick[q.key] === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => choose(q.key, o.id)}
                        className={cn(
                          "lx-choice flex min-h-14 items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-left text-[1.02rem] font-semibold",
                          on && "is-on",
                        )}
                      >
                        {o.label}
                        <span className="lx-tick grid size-6 shrink-0 place-items-center rounded-full">
                          {on && <Check className="size-4" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <ContactGate
                repSlug=""
                store="website"
                repFirst="a Lamp specialist"
                quick={quick}
                utm={{ utm_content: "offer-check" }}
                copy={{
                  kicker: "Your estimate is ready",
                  title: "Where should it go?",
                  intro:
                    "Add your name and number to see your range. A Lamp specialist may call to walk you through it; you can say no to anything.",
                  submit: "See my estimate",
                }}
                onBack={() => setStep(QUESTIONS.length - 1)}
                onDone={(c) => {
                  seedWebsiteStart(quick, c);
                  conversion("offer_check_submitted", { form: "check" });
                  setContact(c);
                }}
              />
            )}
          </div>

          <aside
            aria-label="Your file so far"
            className="ll-glass relative overflow-hidden rounded-[1.6rem] p-6 sm:p-8 lg:sticky lg:top-24"
            style={{ ["--lit" as string]: lit }}
          >
            <div aria-hidden="true" className="lx-filelight" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="lx-label">Your file</span>
                <span className="font-mono text-xs tabular-nums text-mist">
                  {Math.round(lit * 100)}% lit
                </span>
              </div>
              <div className="lx-meter mt-4" aria-hidden="true">
                <span style={{ width: `${lit * 100}%` }} />
              </div>
              <dl className="mt-6 grid gap-0">
                {QUESTIONS.map((x) => (
                  <div
                    key={x.key}
                    className="flex items-baseline justify-between gap-4 border-b border-white/10 py-2.5 last:border-0"
                  >
                    <dt className="text-sm text-mist">{SHORT[x.key]}</dt>
                    <dd
                      className={cn(
                        "text-right text-sm font-semibold transition-colors",
                        quick[x.key] ? "text-paper" : "text-dim",
                      )}
                    >
                      {labelFor(x.key, quick[x.key]) ?? "—"}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6 rounded-2xl bg-black/35 p-5 ring-1 ring-white/10">
                <p className="lx-label">Estimated range</p>
                {contact && est ? (
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-leaf-hi">
                    {money(est.low)} – {money(est.high)}
                  </p>
                ) : (
                  <p className="mt-2 flex items-center gap-2 text-mist">
                    <Lock className="size-4 text-leaf" />
                    {answered < QUESTIONS.length
                      ? "Shows when your file is complete."
                      : "Ready. Add your details to see it."}
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>

        <p className="mt-10 max-w-3xl text-sm leading-relaxed text-dim">
          An estimate from your answers, not an offer or an approval. Real offers come from funders
          after they review your bank statements, and terms vary by funder. Already have an offer in
          hand?{" "}
          <Link to="/offer-check" className="text-mist underline underline-offset-4">
            Read what it really costs
          </Link>
          .
        </p>
      </section>
    </PageShell>
  );
}

function Result({
  quick,
  contact,
  low,
  high,
  fit,
  onContinue,
}: {
  quick: Quick;
  contact: Contact;
  low: number;
  high: number;
  fit: Fit;
  onContinue: () => void;
}) {
  const fits = likelyProducts(fit, quick);
  return (
    <div className="lx-result ll-glass rounded-[1.6rem] p-6 sm:p-9" data-range>
      <p className="lx-label">
        <span className="lx-dot" /> {contact.business}
      </p>
      <h2 className="mt-4 font-serif text-[2.1rem] font-normal leading-[1.05] tracking-[-0.02em] sm:text-5xl">
        {fit === "limited"
          ? `Here's what's realistic, ${contact.first}.`
          : `You have options, ${contact.first}.`}
      </h2>
      <p className="mt-6 text-mist">Businesses like yours often see</p>
      <p className="mt-1 font-mono text-[2.6rem] font-semibold tabular-nums leading-none tracking-[-0.03em] text-leaf-hi sm:text-6xl">
        {money(low)} – {money(high)}
      </p>
      <p className="mt-7 lx-label">Often a fit</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {PRODUCTS.filter((p) => fits.includes(p.name)).map((p) => (
          <li key={p.name} className="rounded-xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
            <span className="font-semibold">{p.name}</span>
            <span className="mt-0.5 block text-sm text-mist">{p.short}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm leading-relaxed text-mist">
        {fit === "limited"
          ? "Newer or smaller businesses have fewer options, but some funders still work with them. We'll be straight with you about what's out there."
          : "A rough estimate from your answers, not an offer. Real offers come from funders after they see your bank statements."}
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onContinue}
          className={cn(btnPrimary, "px-7 py-4 text-base")}
        >
          Get my real offers <ArrowRight className="size-4" />
        </button>
        <Link to="/funding-options" className={btnGhost}>
          How each one works
        </Link>
      </div>
      <p className="mt-3 text-sm text-dim">
        The application takes about 10 minutes and saves as you go. Your answers are already in.
      </p>
    </div>
  );
}
