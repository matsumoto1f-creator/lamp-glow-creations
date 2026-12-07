import { useEffect, useState } from "react";
import { Loader2, MessagesSquare } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { age } from "@/lib/staff";
import { btnPrimary, card } from "@/components/site/layout";
import { chip, chipDark, input, textarea } from "@/components/staff/field-styles";
import {
  CONVERSATION_COLUMNS,
  conversationInsert,
  OUTCOME_LABEL,
  OUTCOMES,
  SPOKE_WITH,
  SPOKE_WITH_LABEL,
  sourceLine,
  type Conversation,
  type Outcome,
  type SpokeWith,
} from "@/lib/conversations";

const label = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-smoke";

/**
 * "We spoke" on a lead or a file: who picked up, how it went and a note, saved as its own record
 * (never overwritten), with every earlier conversation on it listed underneath. Emails picked on
 * the lead's page and Start application add theirs on their own.
 */
export function Conversations({
  leadId,
  fileId,
  defaultName,
  reload = 0,
}: {
  leadId?: number;
  fileId?: string;
  /** Who the lead says they spoke to, to start the name box with. */
  defaultName?: string | null;
  /** Bumped by the page when it did something that logs a conversation (an email went out). */
  reload?: number;
}) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let live = true;
    (async () => {
      let q = sb
        .from("conversations" as never)
        .select(CONVERSATION_COLUMNS)
        .order("happened_at", { ascending: false })
        .limit(50);
      q = leadId ? q.eq("engine_lead_id", leadId) : q.eq("application_id", fileId ?? "");
      const r = await q;
      if (!live) return;
      // before the SQL is run the table isn't there: say nothing rather than a red error
      if (r.error) return setFailed(true);
      setFailed(false);
      setList((r.data ?? []) as unknown as Conversation[]);
    })();
    return () => {
      live = false;
    };
  }, [leadId, fileId, tick, reload]);

  if (failed) return null;

  return (
    <section className={cn(card, "mt-5 p-5")} data-conversations>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <MessagesSquare className="size-4" aria-hidden /> Conversations
          </h3>
          <p className="mt-1 text-xs text-smoke">
            Every real conversation, kept as it happened. Staff &gt; Talked to lists them all.
          </p>
        </div>
        {!open && (
          <button
            type="button"
            className={cn(btnPrimary, "px-5 py-2 max-md:min-h-11")}
            onClick={() => setOpen(true)}
            data-we-spoke
          >
            We spoke
          </button>
        )}
      </div>
      {open && (
        <WeSpokeForm
          {...(leadId ? { leadId } : {})}
          {...(fileId ? { fileId } : {})}
          defaultName={defaultName ?? ""}
          onDone={(saved) => {
            setOpen(false);
            if (saved) setTick((t) => t + 1);
          }}
        />
      )}
      {list === null ? (
        <p className="mt-4 text-xs text-smoke">Loading…</p>
      ) : list.length === 0 ? (
        <p className="mt-4 text-sm text-smoke" data-no-conversations>
          No conversation logged yet.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line" data-conversation-list>
          {list.map((c) => (
            <ConversationRow key={c.id} c={c} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function ConversationRow({ c, title }: { c: Conversation; title?: React.ReactNode }) {
  const who = [
    c.person_name,
    c.spoke_with &&
      (c.person_name ? `(${SPOKE_WITH_LABEL[c.spoke_with]})` : SPOKE_WITH_LABEL[c.spoke_with]),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <li className="py-3 text-sm" data-conversation={c.source}>
      {title}
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="rounded-full bg-forest/10 px-2 py-0.5 text-xs font-semibold text-forest">
          {OUTCOME_LABEL[c.outcome] ?? c.outcome}
        </span>
        {who && <span className="font-semibold">{who}</span>}
        <span className="text-xs text-smoke">
          {c.logged_by_name ? `${c.logged_by_name} · ` : ""}
          {age(c.happened_at)}
          {c.callback_on ? ` · call back ${c.callback_on}` : ""}
        </span>
      </p>
      {c.note && <p className="mt-1 whitespace-pre-wrap text-ink">{c.note}</p>}
      <p className="mt-0.5 text-xs text-smoke">{sourceLine(c)}</p>
    </li>
  );
}

function WeSpokeForm({
  leadId,
  fileId,
  defaultName,
  onDone,
}: {
  leadId?: number;
  fileId?: string;
  defaultName: string;
  onDone: (saved: boolean) => void;
}) {
  const [spokeWith, setSpokeWith] = useState<SpokeWith | null>(null);
  const [name, setName] = useState(defaultName);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [callbackOn, setCallbackOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!outcome) return setError("Pick how it went.");
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    const { error: err } = await sb.from("conversations" as never).insert(
      conversationInsert({
        leadId: leadId ?? null,
        fileId: fileId ?? null,
        spokeWith,
        personName: name,
        outcome,
        note,
        callbackOn: callbackOn || null,
      }) as never,
    );
    setBusy(false);
    if (err) return setError("Couldn't save it. Try again.");
    onDone(true);
  }

  return (
    <div
      className="mt-4 space-y-4 rounded-2xl bg-ink/[0.03] p-4 ring-1 ring-line"
      data-we-spoke-form
    >
      <div>
        <span className={label}>Who picked up</span>
        <div className="flex flex-wrap gap-2">
          {SPOKE_WITH.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={spokeWith === k}
              className={cn(spokeWith === k ? chipDark : chip, "min-h-11 px-4")}
              onClick={() => setSpokeWith(spokeWith === k ? null : k)}
              data-spoke-with={k}
            >
              {SPOKE_WITH_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      <label className="block text-sm">
        <span className={label}>Their name</span>
        <input
          className={input}
          value={name}
          maxLength={120}
          placeholder="Who you spoke to"
          onChange={(e) => setName(e.target.value)}
          data-we-spoke-name
        />
      </label>
      <div>
        <span className={label}>How it went</span>
        <div className="flex flex-wrap gap-2">
          {OUTCOMES.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={outcome === k}
              className={cn(outcome === k ? chipDark : chip, "min-h-11 px-4")}
              onClick={() => setOutcome(k)}
              data-outcome={k}
            >
              {OUTCOME_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      {outcome === "callback" && (
        <label className="block text-sm">
          <span className={label}>Call back on</span>
          <input
            className={input}
            type="date"
            value={callbackOn}
            onChange={(e) => setCallbackOn(e.target.value)}
            data-we-spoke-callback
          />
        </label>
      )}
      <label className="block text-sm">
        <span className={label}>What they said</span>
        <textarea
          className={textarea}
          value={note}
          maxLength={2000}
          placeholder="What they need, how much, how soon"
          onChange={(e) => setNote(e.target.value)}
          data-we-spoke-note
        />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={cn(btnPrimary, "px-5 py-2 max-md:min-h-11")}
          disabled={busy || !outcome}
          onClick={() => void save()}
          data-we-spoke-save
        >
          {busy && <Loader2 className="size-4 animate-spin" />} Save conversation
        </button>
        <button
          type="button"
          className="px-4 py-2 text-sm font-semibold text-smoke hover:text-ink max-md:min-h-11"
          onClick={() => onDone(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
