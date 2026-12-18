import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PageShell, Eyebrow, btnPrimary } from "@/components/site/layout";
import { FUNDING_OPTIONS, MOTTO } from "@/content/home";
import { seo } from "@/lib/site";

export const Route = createFileRoute("/funding-options")({
  head: () =>
    seo({
      path: "/funding-options",
      title: "Funding options — Lamp",
      description:
        "Invoice factoring, equipment financing, lines of credit, term financing and working capital: what each one is, how it works, what it costs and what you'll need.",
    }),
  component: FundingOptionsPage,
});

const LABELS = [
  ["what", "What it is"],
  ["how", "How it works"],
  ["cost", "What it costs"],
  ["need", "What you'll need"],
  ["fits", "Good for"],
] as const;

function FundingOptionsPage() {
  return (
    <PageShell tone="night">
      <section className="mx-auto max-w-3xl px-5 pb-24 pt-14 sm:px-6 sm:pt-20">
        <Eyebrow>Funding options</Eyebrow>
        <h1 className="mt-5 font-display text-4xl font-bold tracking-tight sm:text-5xl">{MOTTO}</h1>
        <p className="mt-5 text-lg leading-relaxed text-mist">
          Open any of these to see how it works, what it costs and what you'll need. One application
          covers all of them.
        </p>

        <div className="mt-10 grid gap-3">
          {FUNDING_OPTIONS.map((o) => (
            <details
              key={o.id}
              id={o.id}
              className="ll-glass group rounded-2xl p-5 open:ring-1 open:ring-leaf/60 sm:p-6"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-4 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-display text-xl font-semibold">{o.name}</span>
                  <span className="mt-1 block text-mist">{o.short}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="mt-1 size-5 shrink-0 text-leaf transition group-open:rotate-180"
                />
              </summary>
              <dl className="mt-5 grid gap-4 border-t border-white/10 pt-5">
                {LABELS.map(([key, label]) => (
                  <div key={key}>
                    <dt className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.13em] text-dim">
                      {label}
                    </dt>
                    <dd className="mt-1 leading-relaxed text-paper">{o[key]}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ))}
        </div>

        <Link to="/application" className={`${btnPrimary} mt-12`}>
          Check my options <ArrowRight className="size-4" />
        </Link>
      </section>
    </PageShell>
  );
}
