import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { SITE, seo } from "@/lib/site";
import { btnGhost, btnPrimary, PageShell } from "@/components/site/layout";
import { TRACK_RECORD } from "@/content/home";

/**
 * Partners (Asad's final plan, 2026-12-18): the home page is written for business owners; investors,
 * funders and people who want to build Lamp get this page. Nothing here is a number or a claim
 * that isn't on the home page already: the team's track record line, and how Lamp works.
 */
export const Route = createFileRoute("/partners")({
  head: () =>
    seo({
      path: "/partners",
      title: "Partners — Lamp",
      description:
        "For funders, investors and people who want to build Lamp: how Lamp brings clean, complete small-business files to its funder network, and how to reach the partner desk.",
    }),
  component: Partners,
});

const DOORS = [
  {
    n: "01",
    who: "Funders and ISOs",
    title: "Clean files, owners who understand the terms.",
    body: "Lamp submits complete files: the signed application, bank statements and a plain summary of the business. Owners see payback, payment and term in dollars before they sign, so there are fewer surprises on your side too.",
    action: "Reach the partner desk",
    subject: "Funder partnership",
  },
  {
    n: "02",
    who: "Investors",
    title: "A clearer way for small businesses to raise capital.",
    body: "Lamp pairs one application with a network of funders and shows owners every offer side by side. If you back companies that make small-business finance easier to understand, we'd like to talk.",
    action: "Start a conversation",
    subject: "Investor inquiry",
  },
  {
    n: "03",
    who: "People who want to build it",
    title: "Funding specialists, engineers and operators.",
    body: "Lamp is growing. If you're good with owners on the phone, or you build the tools that get them funded faster, tell us what you'd do here.",
    action: "Introduce yourself",
    subject: "Working at Lamp",
  },
] as const;

function Partners() {
  return (
    <PageShell tone="night">
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-14 sm:px-6 sm:pt-24">
        <p className="lx-label">
          <span className="lx-dot" /> Partners
        </p>
        <h1 className="mt-5 max-w-[16ch] font-serif text-[2.8rem] font-normal leading-[1] tracking-[-0.03em] sm:text-7xl">
          Built with the people who fund <em className="italic text-leaf-hi">Main Street.</em>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-mist">
          {TRACK_RECORD
            ? `Our team has helped businesses raise over ${TRACK_RECORD}. Lamp brings that experience to owner-operators across the U.S., with one application and every offer in plain dollars.`
            : "Lamp brings owner-operators across the U.S. one application and every offer in plain dollars."}
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32">
        <div className="lx-rule" />
        <ul>
          {DOORS.map((d) => (
            <li
              key={d.n}
              className="lx-reveal grid gap-6 border-b border-white/10 py-10 md:grid-cols-[0.35fr_1fr_auto] md:items-start md:gap-10"
            >
              <p className="lx-label">
                <span className="text-leaf-hi">[{d.n}]</span> {d.who}
              </p>
              <div>
                <h2 className="font-serif text-[1.9rem] font-normal leading-[1.08] tracking-[-0.02em] sm:text-[2.4rem]">
                  {d.title}
                </h2>
                <p className="mt-4 max-w-2xl leading-relaxed text-mist">{d.body}</p>
              </div>
              <a
                className={cn(btnGhost, "self-start")}
                href={`mailto:${SITE.partnersEmail}?subject=${encodeURIComponent(d.subject)}`}
              >
                {d.action}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-mist">
          Partner desk:{" "}
          <a
            className="text-paper underline underline-offset-4"
            href={`mailto:${SITE.partnersEmail}`}
          >
            {SITE.partnersEmail}
          </a>
        </p>
      </section>

      <section className="lx-fin px-5 pb-28 text-center sm:px-6">
        <h2 className="mx-auto max-w-[18ch] font-serif text-[2.2rem] font-normal leading-[1.05] tracking-[-0.02em] sm:text-5xl">
          Run a business? <em className="italic text-leaf-hi">This way.</em>
        </h2>
        <Link to="/check" className={cn(btnPrimary, "mt-8 px-8 py-4 text-base")}>
          Check my options <ArrowRight className="size-4" />
        </Link>
      </section>
    </PageShell>
  );
}
