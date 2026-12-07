import { useEffect, useState } from "react";
import { Loader2, Lock, UserPlus } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { btnPrimary, card } from "@/components/site/layout";
import { input } from "@/components/staff/field-styles";
import { ENGINE_STATUS_LABEL, type EngineStatus } from "@/lib/engine-leads";
import {
  blocksAdd,
  EMPTY_LEAD,
  matchedWord,
  readyToAdd,
  takenLine,
  worthSearching,
  type AddLeadResult,
  type LeadMatch,
  type NewLead,
} from "@/lib/add-lead";

const label = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-smoke";

/**
 * Engine leads > Add a lead. As the rep types, whatever Lamp already has comes up to open. Add
 * shows only when nothing has the same phone or email; the database checks again when it adds.
 */
export function AddLead({
  isAdmin,
  repSlug,
  reps,
  onOpen,
  onClose,
}: {
  isAdmin: boolean;
  repSlug: string | null;
  reps: { slug: string; name: string }[];
  /** open a lead's page */
  onOpen: (id: number) => void;
  onClose: () => void;
}) {
  const [lead, setLead] = useState<NewLead>(EMPTY_LEAD);
  const [rep, setRep] = useState(repSlug ?? "");
  const [matches, setMatches] = useState<LeadMatch[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (k: keyof NewLead) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setLead((l) => ({ ...l, [k]: e.target.value }));

  // look up what's already in Lamp after a pause in typing
  useEffect(() => {
    if (!worthSearching(lead)) {
      setMatches(null);
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    let live = true;
    setLooking(true);
    const t = window.setTimeout(async () => {
      const { data, error: err } = await sb.rpc(
        "find_lead_matches" as never,
        {
          _name: lead.name,
          _phone: lead.phone,
          _email: lead.email,
        } as never,
      );
      if (!live) return;
      setLooking(false);
      if (err) {
        setError(
          "Couldn't check Lamp for this lead. If this is new, the database step may not be run yet.",
        );
        return;
      }
      setError("");
      setMatches((data ?? []) as unknown as LeadMatch[]);
    }, 350);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [lead]);

  const blocked = (matches ?? []).some(blocksAdd);
  const canAdd = readyToAdd(lead) && !blocked && !looking && matches !== null;

  async function add() {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await sb.rpc(
      "add_lead_by_hand" as never,
      {
        _name: lead.name,
        _phone: lead.phone,
        _email: lead.email,
        _contact_name: lead.contactName,
        _city: lead.city,
        _state: lead.state,
        _industry: lead.industry,
        _rep_slug: isAdmin ? rep || null : null,
      } as never,
    );
    setBusy(false);
    if (err) return setError("Couldn't add it. Try again.");
    const r = data as unknown as AddLeadResult;
    if (r.result === "added" || r.result === "exists") return onOpen(r.id);
    if (r.result === "taken") return setError(takenLine(r.rep_name));
    setError(r.message);
  }

  return (
    <section className={cn(card, "mt-4 p-5")} data-add-lead>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <UserPlus className="size-4" aria-hidden /> Add a lead
          </h3>
          <p className="mt-1 text-xs text-smoke">
            Type the business, phone or email. If Lamp already has it, it comes up here to open.
          </p>
        </div>
        <button
          type="button"
          className="px-3 py-2 text-sm font-semibold text-smoke hover:text-ink max-md:min-h-11"
          onClick={onClose}
        >
          Close
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Business name" required>
          <input
            className={input}
            value={lead.name}
            onChange={set("name")}
            maxLength={200}
            autoFocus
            data-add-lead-name
          />
        </Field>
        <Field label="Phone" required>
          <input
            className={input}
            value={lead.phone}
            onChange={set("phone")}
            inputMode="tel"
            maxLength={40}
            data-add-lead-phone
          />
        </Field>
        <Field label="Email">
          <input
            className={input}
            value={lead.email}
            onChange={set("email")}
            type="email"
            maxLength={200}
            data-add-lead-email
          />
        </Field>
        <Field label="Who you spoke to">
          <input
            className={input}
            value={lead.contactName}
            onChange={set("contactName")}
            maxLength={120}
            data-add-lead-contact
          />
        </Field>
        <Field label="City">
          <input className={input} value={lead.city} onChange={set("city")} maxLength={80} />
        </Field>
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <Field label="State">
            <input
              className={input}
              value={lead.state}
              onChange={set("state")}
              maxLength={2}
              placeholder="NY"
              data-add-lead-state
            />
          </Field>
          <Field label="Industry">
            <input
              className={input}
              value={lead.industry}
              onChange={set("industry")}
              maxLength={80}
            />
          </Field>
        </div>
        {isAdmin && (
          <Field label="Whose lead">
            <select
              className={input}
              value={rep}
              onChange={(e) => setRep(e.target.value)}
              data-add-lead-rep
            >
              <option value="">Mine</option>
              {reps.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {looking && (
        <p className="mt-4 flex items-center gap-2 text-xs text-smoke">
          <Loader2 className="size-3.5 animate-spin" /> Checking Lamp…
        </p>
      )}

      {!looking && matches && matches.length > 0 && (
        <div className="mt-4" data-add-lead-matches>
          <p className={label}>{blocked ? "Already in Lamp" : "Similar leads"}</p>
          <ul className="divide-y divide-line rounded-2xl ring-1 ring-line">
            {matches.map((m, i) => (
              <li
                key={m.id ?? `x${i}`}
                className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
                data-add-lead-match={m.matched_on}
              >
                {m.can_open && m.id != null ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{m.name ?? "A lead"}</p>
                      <p className="text-xs text-smoke">
                        {[
                          matchedWord(m.matched_on),
                          [m.city, m.state].filter(Boolean).join(", "),
                          m.phone,
                          m.status
                            ? (ENGINE_STATUS_LABEL[m.status as EngineStatus] ?? m.status)
                            : null,
                          m.rep_name,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={cn(btnPrimary, "px-4 py-2 max-md:min-h-11")}
                      onClick={() => onOpen(m.id!)}
                      data-add-lead-open={m.id}
                    >
                      Open lead
                    </button>
                  </>
                ) : (
                  <p className="flex items-center gap-2 text-smoke">
                    <Lock className="size-4 shrink-0" aria-hidden />
                    {matchedWord(m.matched_on)}. {takenLine(m.rep_name)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!looking && matches && matches.length === 0 && readyToAdd(lead) && (
        <p className="mt-4 text-sm" data-add-lead-new>
          Nothing in Lamp has this phone{lead.email.trim() ? " or email" : ""}. Add it as a new
          lead.
        </p>
      )}

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={cn(btnPrimary, "px-5 py-2 max-md:min-h-11")}
          disabled={!canAdd || busy}
          onClick={() => void add()}
          data-add-lead-save
        >
          {busy && <Loader2 className="size-4 animate-spin" />} Add lead
        </button>
        <p className="text-xs text-smoke">
          {blocked
            ? "This phone or email is already in Lamp, so there's nothing to add."
            : !readyToAdd(lead)
              ? "A business name and a 10-digit phone are needed."
              : isAdmin
                ? "It goes in as Tier A, New, for the rep picked."
                : "It goes in as yours, Tier A, New."}
        </p>
      </div>
    </section>
  );
}

function Field({
  label: text,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className={label}>
        {text}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {children}
    </label>
  );
}
