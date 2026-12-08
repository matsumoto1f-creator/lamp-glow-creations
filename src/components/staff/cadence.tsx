import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, Check, Copy, Loader2, Mail, Phone, RefreshCw } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { btnOutline, card } from "@/components/site/layout";
import { chip } from "@/components/staff/field-styles";
import { nyDay } from "@/lib/calendar";
import { localTime, openWord } from "@/lib/local-time";
import {
  CADENCE_OWNER,
  LAST_DAY,
  OUTCOME_LABEL,
  STOP_LABEL,
  TOUCHES,
  missingFunction,
  nextStep,
  planWords,
  stopSignals,
  touchOrder,
  type CadenceLead,
  type MarkedTouch,
  type Outcome,
  type Step,
  type StopSignal,
  type Touch,
} from "@/lib/cadence";
import { REPLY_SOURCE } from "@/lib/email-replies";

/**
 * Staff > My follow-ups: Asad's seven-touch cadence (src/lib/cadence.ts). Only the user on the rep
 * seat "asad" sees the tab, and the database refuses everyone else. It lists what is due today,
 * what is coming, and the leads not started yet; Asad marks each call, and the engine's emails
 * count on their own once they are sent (after his approval). Nothing here sends anything.
 */

type Lead = {
  id: number;
  name: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  status: string;
  email: string | null;
  contact_email: string | null;
};
type Row = { lead: Lead; on: CadenceLead; step: Step };

const OPEN_STATUSES = ["new", "called", "no_answer", "callback"];
const START_SIZES = [10, 25, 50] as const;

function randomToken() {
  const b = new Uint8Array(30);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const sayOn = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export function Cadence({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [waiting, setWaiting] = useState<Lead[]>([]);
  const [feed, setFeed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [size, setSize] = useState<number>(10);
  const [copied, setCopied] = useState(false);
  const today = nyDay(Date.now());

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    setError(null);
    const [on, touches, sent, feedRow, stops] = await Promise.all([
      sb
        .from("follow_up_leads" as never)
        .select("engine_lead_id,started_on,stopped_at,stop_reason"),
      sb.from("follow_up_touches" as never).select("engine_lead_id,touch,outcome,done_at"),
      sb.rpc("follow_up_sent_emails" as never),
      sb
        .from("follow_up_feed" as never)
        .select("token")
        .maybeSingle(),
      sb.rpc("follow_up_stops" as never),
    ]);
    const err = on.error ?? touches.error ?? sent.error;
    if (err) {
      setError(
        err.code === "42P01" || err.code === "PGRST205" || err.code === "PGRST202"
          ? "My follow-ups needs its database step first (supabase/migrations/20261208120000_asad_follow_up.sql)."
          : err.message,
      );
      setRows([]);
      return;
    }
    // A reply or a do-not-contact mark must never be missed quietly: only the reply step not being
    // run yet lets the list show, and then it says so.
    if (stops.error && !missingFunction(stops.error.code)) {
      setError(stops.error.message);
      setRows([]);
      return;
    }
    const notice = stops.error
      ? "Replies and do-not-contact marks on other leads don't stop a cadence yet: run supabase/migrations/20261208150000_follow_up_replies.sql."
      : null;
    const stopBy = stopSignals((stops.data ?? []) as unknown as StopSignal[]);
    const enrolled = (on.data ?? []) as unknown as {
      engine_lead_id: number;
      started_on: string;
      stopped_at: string | null;
      stop_reason: string | null;
    }[];
    const ids = enrolled.map((r) => r.engine_lead_id);
    const [leads, talks, open] = await Promise.all([
      ids.length
        ? sb
            .from("engine_leads")
            .select("id,name,city,state,phone,status,email,contact_email")
            .in("id", ids)
        : Promise.resolve({ data: [], error: null }),
      ids.length
        ? sb
            .from("conversations" as never)
            .select("engine_lead_id,happened_at")
            .in("engine_lead_id", ids)
            .eq("source" as never, "logged" as never)
        : Promise.resolve({ data: [], error: null }),
      sb
        .from("engine_leads")
        .select("id,name,city,state,phone,status,email,contact_email")
        .eq("rep_slug", CADENCE_OWNER)
        .in("status", OPEN_STATUSES)
        // someone who wrote back is answered from Email replies, not put on a cold cadence
        .neq("source", REPLY_SOURCE)
        .order("id", { ascending: true })
        .limit(500),
    ]);
    const e2 = leads.error ?? talks.error ?? open.error;
    if (e2) {
      setError(e2.message);
      setRows([]);
      return;
    }
    const byId = new Map(((leads.data ?? []) as Lead[]).map((l) => [l.id, l]));
    const marked = (touches.data ?? []) as unknown as (MarkedTouch & { engine_lead_id: number })[];
    const sentRows = (sent.data ?? []) as unknown as {
      engine_lead_id: number;
      sent: number;
      last_sent_at: string | null;
    }[];
    const sentBy = new Map(sentRows.map((s) => [s.engine_lead_id, s.sent]));
    const lastBy = new Map(sentRows.map((s) => [s.engine_lead_id, s.last_sent_at]));
    const talked = (talks.data ?? []) as unknown as {
      engine_lead_id: number;
      happened_at: string;
    }[];
    const out: Row[] = [];
    for (const r of enrolled) {
      const lead = byId.get(r.engine_lead_id);
      if (!lead) continue;
      const since = Date.parse(r.started_on) - 86_400_000;
      const c: CadenceLead = { id: lead.id, status: lead.status, ...r };
      out.push({
        lead,
        on: c,
        step: nextStep(
          c,
          marked.filter((m) => m.engine_lead_id === lead.id),
          {
            emailsSent: sentBy.get(lead.id) ?? 0,
            lastEmailAt: lastBy.get(lead.id) ?? null,
            hasEmail: !!(lead.email || lead.contact_email),
            talkedSince: talked.some(
              (t) => t.engine_lead_id === lead.id && Date.parse(t.happened_at) >= since,
            ),
            ...stopBy.get(lead.id),
          },
          nyDay(Date.now()),
        ),
      });
    }
    setRows(out);
    const taken = new Set(ids);
    setWaiting(((open.data ?? []) as Lead[]).filter((l) => !taken.has(l.id)));
    setFeed((feedRow.data as { token: string } | null)?.token ?? null);
    setError(notice);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(key: string, fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(key);
    setError(null);
    const r = await fn();
    setBusy(null);
    if (r.error) setError(r.error.message);
    else await load();
  }

  const sb = getSupabase();
  const mark = (row: Row, t: Touch, outcome: Outcome) =>
    act(`${row.lead.id}:${outcome}`, async () => {
      const r = await sb!
        .from("follow_up_touches" as never)
        .insert({ engine_lead_id: row.lead.id, touch: t.n, outcome } as never);
      if (r.error || outcome !== "talked") return r;
      return sb!
        .from("follow_up_leads" as never)
        .update({ stopped_at: new Date().toISOString(), stop_reason: "talked" } as never)
        .eq("engine_lead_id", row.lead.id);
    });
  const takeOff = (row: Row) =>
    act(`${row.lead.id}:off`, () =>
      sb!
        .from("follow_up_leads" as never)
        .update({ stopped_at: new Date().toISOString(), stop_reason: "removed" } as never)
        .eq("engine_lead_id", row.lead.id),
    );
  const start = () =>
    act("start", () =>
      sb!
        .from("follow_up_leads" as never)
        .insert(
          waiting.slice(0, size).map((l) => ({ engine_lead_id: l.id, started_on: today })) as never,
        ),
    );
  const makeFeed = () =>
    act("feed", () =>
      sb!
        .from("follow_up_feed" as never)
        .upsert({ owner: userId, token: randomToken() } as never, { onConflict: "owner" }),
    );

  const due = useMemo(
    () =>
      (rows ?? [])
        .filter((r) => r.step.state === "due")
        .sort((a, b) =>
          a.step.state === "due" && b.step.state === "due" ? a.step.on.localeCompare(b.step.on) : 0,
        ),
    [rows],
  );
  const upcoming = useMemo(
    () =>
      (rows ?? [])
        .filter((r) => r.step.state === "upcoming")
        .sort((a, b) =>
          a.step.state === "upcoming" && b.step.state === "upcoming"
            ? a.step.on.localeCompare(b.step.on)
            : 0,
        ),
    [rows],
  );
  const stopped = (rows ?? []).filter((r) => r.step.state === "stopped");
  const feedUrl = feed ? `${window.location.origin}/api/follow-up/feed?t=${feed}` : null;

  return (
    <section className="mt-8 space-y-6" data-cadence>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="max-w-2xl text-sm text-smoke">
            Seven touches over {LAST_DAY} business days: {planWords()}. Business days skip weekends,
            federal holidays, Dec 24 and Dec 31, and a touch that happens late moves the ones after
            it. The emails count once the engine sends them after your approval. Calls: weekdays
            8:30 to 5:30 their time, you dial, no prerecorded voicemails. A reply to the email, a
            real conversation, a do-not-contact mark on any lead with the same email or phone, or
            the lead moving on ends it. Only your account sees this.
          </p>
        </div>
        <button
          type="button"
          className={cn(btnOutline, "gap-2")}
          onClick={() => void load()}
          data-cadence-refresh
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {error && (
        <p className="rounded-xl bg-sand px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {rows === null ? (
        <p className="flex items-center gap-2 text-sm text-smoke">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading
        </p>
      ) : (
        <>
          <div className={cn(card, "p-5")} data-cadence-due>
            <h3 className="font-semibold">
              Due today <span className="text-smoke">({due.length})</span>
            </h3>
            {due.length === 0 ? (
              <p className="mt-2 text-sm text-smoke">Nothing due. Start more leads below.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {due.map((r) => (
                  <DueRow
                    key={r.lead.id}
                    row={r}
                    busy={busy}
                    onMark={(t, o) => void mark(r, t, o)}
                    onOff={() => void takeOff(r)}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className={cn(card, "p-5")} data-cadence-upcoming>
            <h3 className="font-semibold">
              Coming up <span className="text-smoke">({upcoming.length})</span>
            </h3>
            {upcoming.length === 0 ? (
              <p className="mt-2 text-sm text-smoke">Nothing scheduled yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {upcoming.slice(0, 40).map((r) =>
                  r.step.state === "upcoming" ? (
                    <li
                      key={r.lead.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        <LeadLink lead={r.lead} /> · {r.step.touch.label}
                      </span>
                      <span className="text-smoke">{sayOn(r.step.on)}</span>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </div>

          <div className={cn(card, "p-5")} data-cadence-start>
            <h3 className="font-semibold">
              Not started <span className="text-smoke">({waiting.length})</span>
            </h3>
            <p className="mt-1 text-sm text-smoke">
              Your open engine leads that aren't on the cadence. Replies to Lamp's email stay in
              Email replies. Each lead takes four calls, so 200 calls a day carries about 50 new
              leads a day.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {START_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={cn(chip, size === n && "border-ink font-semibold")}
                  aria-pressed={size === n}
                  onClick={() => setSize(n)}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                className={cn(btnOutline, "gap-2")}
                disabled={!waiting.length || busy === "start"}
                onClick={() => void start()}
                data-cadence-start-button
              >
                {busy === "start" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {waiting.length
                  ? `Start the next ${Math.min(size, waiting.length)} today`
                  : "All your open leads are on it"}
              </button>
            </div>
          </div>

          <div className={cn(card, "p-5")} data-cadence-feed>
            <h3 className="flex items-center gap-2 font-semibold">
              <CalendarPlus className="h-4 w-4" /> On your Google Calendar
            </h3>
            {feedUrl ? (
              <>
                <p className="mt-1 text-sm text-smoke">
                  In Google Calendar: Other calendars, +, From URL, paste this link. Google
                  refreshes it every few hours. Anyone with the link can read your follow-up list,
                  so keep it to yourself; a new link turns the old one off.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <code className="max-w-full break-all rounded-lg bg-sand px-3 py-2 text-xs">
                    {feedUrl}
                  </code>
                  <button
                    type="button"
                    className={cn(btnOutline, "gap-2")}
                    onClick={() => {
                      void navigator.clipboard.writeText(feedUrl).then(() => setCopied(true));
                    }}
                  >
                    <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    className={btnOutline}
                    disabled={busy === "feed"}
                    onClick={() => void makeFeed()}
                  >
                    New link
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className={cn(btnOutline, "mt-3 gap-2")}
                disabled={busy === "feed"}
                onClick={() => void makeFeed()}
                data-cadence-feed-make
              >
                Make my calendar link
              </button>
            )}
          </div>

          {stopped.length > 0 && (
            <div className={cn(card, "p-5")} data-cadence-stopped>
              <h3 className="font-semibold">
                Finished or stopped <span className="text-smoke">({stopped.length})</span>
              </h3>
              <ul className="mt-3 divide-y divide-line text-sm">
                {stopped.slice(0, 40).map((r) => (
                  <li
                    key={r.lead.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <LeadLink lead={r.lead} />
                    <span className="text-smoke">
                      {r.step.state === "stopped"
                        ? (STOP_LABEL[r.step.reason] ?? r.step.reason)
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function LeadLink({ lead }: { lead: Lead }) {
  return (
    <Link
      to="/staff"
      search={{ view: "engine", elead: lead.id }}
      className="font-medium text-ink underline-offset-2 hover:underline"
    >
      {lead.name ?? "A lead"}
    </Link>
  );
}

function DueRow({
  row,
  busy,
  onMark,
  onOff,
}: {
  row: Row;
  busy: string | null;
  onMark: (t: Touch, o: Outcome) => void;
  onOff: () => void;
}) {
  if (row.step.state !== "due") return null;
  const t = row.step.touch;
  const lt = localTime(row.lead.state);
  const outcomes: Outcome[] =
    t.kind === "call" ? ["talked", "voicemail", "no_answer"] : ["sent", "skipped"];
  const working = busy?.startsWith(`${row.lead.id}:`);
  return (
    <li className="py-3" data-cadence-row={row.lead.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <LeadLink lead={row.lead} />
          <span className="text-sm text-smoke">
            {" "}
            · {[row.lead.city, row.lead.state].filter(Boolean).join(", ")}
            {lt ? ` · ${lt.label}, ${openWord(lt)}` : ""}
          </span>
        </div>
        <span className={cn(chip, row.step.late && "border-amber-500 text-amber-800")}>
          {t.kind === "call" ? (
            <Phone className="mr-1 inline h-3 w-3" />
          ) : (
            <Mail className="mr-1 inline h-3 w-3" />
          )}
          Touch {touchOrder(t)} of {TOUCHES.length}: {t.label}
          {row.step.late ? ` · due ${sayOn(row.step.on)}` : ""}
        </span>
      </div>
      <p className="mt-1 text-sm text-smoke">
        {t.hint}
        {t.kind === "call" && row.lead.phone ? ` ${row.lead.phone}` : ""}
        {t.kind === "call"
          ? " Talked ends the cadence; log the call on the lead with We spoke."
          : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {outcomes.map((o) => (
          <button
            key={o}
            type="button"
            className={chip}
            disabled={!!working}
            onClick={() => onMark(t, o)}
            data-cadence-mark={o}
          >
            {OUTCOME_LABEL[o]}
          </button>
        ))}
        <button
          type="button"
          className={cn(chip, "text-smoke")}
          disabled={!!working}
          onClick={onOff}
        >
          Take off
        </button>
      </div>
    </li>
  );
}
