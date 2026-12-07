import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { card } from "@/components/site/layout";
import { chip, chipDark } from "@/components/staff/field-styles";
import { ConversationRow } from "@/components/staff/conversations";
import {
  CONVERSATION_COLUMNS,
  OUTCOME_LABEL,
  OUTCOMES,
  type Conversation,
  type Outcome,
} from "@/lib/conversations";

const PERIODS = [
  { key: "today", label: "Today", days: 0 },
  { key: "week", label: "7 days", days: 7 },
  { key: "month", label: "30 days", days: 30 },
  { key: "all", label: "All", days: null },
] as const;
type Period = (typeof PERIODS)[number]["key"];

/** Midnight today in this browser, or `days` before now. */
function sinceOf(p: Period, now = new Date()): string | null {
  const d = PERIODS.find((x) => x.key === p)!.days;
  if (d === null) return null;
  if (d === 0) {
    const m = new Date(now);
    m.setHours(0, 0, 0, 0);
    return m.toISOString();
  }
  return new Date(now.getTime() - d * 86_400_000).toISOString();
}

/**
 * Staff > Talked to: every real conversation with a merchant, newest first. Only what a person
 * logged (We spoke), an email or Start application on a lead's page right after a call, and what
 * the leads' notes already said. No imports, no email engine, no reminders. A rep sees their own
 * leads and files; an admin sees everyone's and can pick a rep.
 */
export function TalkedTo({
  isAdmin,
  reps,
}: {
  isAdmin: boolean;
  reps: { slug: string; name: string }[];
}) {
  const [period, setPeriod] = useState<Period>("week");
  const [rep, setRep] = useState("all");
  const [outcome, setOutcome] = useState<Outcome | "all">("all");
  const [rows, setRows] = useState<Conversation[] | null>(null);
  const [names, setNames] = useState<{ leads: Map<number, string>; files: Map<string, string> }>({
    leads: new Map(),
    files: new Map(),
  });
  const [error, setError] = useState("");

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let live = true;
    setRows(null);
    (async () => {
      let q = sb
        .from("conversations" as never)
        .select(CONVERSATION_COLUMNS)
        .order("happened_at", { ascending: false })
        .limit(500);
      const since = sinceOf(period);
      if (since) q = q.gte("happened_at", since);
      if (rep !== "all") q = q.eq("rep_slug", rep);
      if (outcome !== "all") q = q.eq("outcome", outcome);
      const r = await q;
      if (!live) return;
      if (r.error) {
        setError(
          "Couldn't load conversations. If this is new, the database step may not be run yet.",
        );
        return setRows([]);
      }
      setError("");
      const list = (r.data ?? []) as unknown as Conversation[];
      const leadIds = [
        ...new Set(list.map((c) => c.engine_lead_id).filter((x): x is number => !!x)),
      ];
      const fileIds = [
        ...new Set(list.map((c) => c.application_id).filter((x): x is string => !!x)),
      ];
      const [l, f] = await Promise.all([
        leadIds.length
          ? sb.from("engine_leads").select("id,name,city,state").in("id", leadIds)
          : Promise.resolve({ data: [] }),
        fileIds.length
          ? sb.from("applications").select("id,business_name").in("id", fileIds)
          : Promise.resolve({ data: [] }),
      ]);
      if (!live) return;
      const leads = new Map<number, string>();
      for (const x of (l.data ?? []) as {
        id: number;
        name: string | null;
        city: string | null;
        state: string | null;
      }[])
        leads.set(
          x.id,
          [x.name ?? "A lead", [x.city, x.state].filter(Boolean).join(", ")]
            .filter(Boolean)
            .join(" · "),
        );
      const files = new Map<string, string>();
      for (const x of (f.data ?? []) as { id: string; business_name: string | null }[])
        files.set(x.id, x.business_name ?? "A file");
      setNames({ leads, files });
      setRows(list);
    })();
    return () => {
      live = false;
    };
  }, [period, rep, outcome]);

  const summary = useMemo(() => {
    if (!rows) return null;
    const people = new Set(rows.map((c) => c.engine_lead_id ?? c.application_id));
    const owners = rows.filter((c) => c.spoke_with === "owner").length;
    return { count: rows.length, people: people.size, owners };
  }, [rows]);

  return (
    <section className="mt-6" data-talked-to>
      <h2 className="text-lg font-semibold">Talked to</h2>
      <p className="mt-1 text-sm text-smoke">
        Every real conversation, newest first: We spoke, an email picked on a lead&apos;s page after
        the call, and Start application. Imports and automatic emails never show here.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={period === p.key}
            className={cn(period === p.key ? chipDark : chip, "min-h-11 px-4")}
            onClick={() => setPeriod(p.key)}
            data-period={p.key}
          >
            {p.label}
          </button>
        ))}
        {isAdmin && (
          <select
            className="min-h-11 rounded-full bg-white px-4 text-sm ring-1 ring-line"
            value={rep}
            onChange={(e) => setRep(e.target.value)}
            aria-label="Rep"
            data-talked-rep
          >
            <option value="all">Every rep</option>
            {reps.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.name}
              </option>
            ))}
          </select>
        )}
        <select
          className="min-h-11 rounded-full bg-white px-4 text-sm ring-1 ring-line"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value as Outcome | "all")}
          aria-label="How it went"
          data-talked-outcome
        >
          <option value="all">Any outcome</option>
          {OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {OUTCOME_LABEL[o]}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {summary && (
        <p className="mt-4 text-sm" data-talked-summary>
          <span className="font-semibold">{summary.count}</span> conversation
          {summary.count === 1 ? "" : "s"} with{" "}
          <span className="font-semibold">{summary.people}</span>{" "}
          {summary.people === 1 ? "business" : "businesses"}
          {summary.owners ? ` · ${summary.owners} with the owner` : ""}
        </p>
      )}

      <div className={cn(card, "mt-3 px-5")}>
        {rows === null ? (
          <p className="py-5 text-sm text-smoke">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="py-5 text-sm text-smoke" data-talked-empty>
            No conversations in this period. Press We spoke on a lead or a file after a real call.
          </p>
        ) : (
          <ul className="divide-y divide-line" data-talked-list>
            {rows.map((c) => (
              <ConversationRow
                key={c.id}
                c={c}
                title={
                  <p className="mb-1 font-semibold">
                    {c.engine_lead_id ? (
                      <Link
                        to="/staff"
                        search={{ view: "engine", elead: c.engine_lead_id }}
                        className="underline-offset-4 hover:underline"
                      >
                        {names.leads.get(c.engine_lead_id) ?? "A lead"}
                      </Link>
                    ) : c.application_id ? (
                      <Link
                        to="/staff"
                        search={{ file: c.application_id }}
                        className="underline-offset-4 hover:underline"
                      >
                        {names.files.get(c.application_id) ?? "A file"}
                      </Link>
                    ) : null}
                  </p>
                }
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
