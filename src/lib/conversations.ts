// Talked to (migration 20261207120000_conversations.sql): every real conversation with a merchant
// as its own record, so a call that happened is never lost behind a status, an import or an
// automatic email. Pure types, labels and helpers, shared by the lead page, the file and the tab.

export const OUTCOMES = [
  "interested",
  "applying",
  "has_offer",
  "not_now",
  "callback",
  "not_interested",
  "wrong_person",
  "other",
] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const isOutcome = (v: unknown): v is Outcome =>
  typeof v === "string" && (OUTCOMES as readonly string[]).includes(v);

/** In the rep's words, for the buttons and the list. */
export const OUTCOME_LABEL: Record<Outcome, string> = {
  interested: "Interested",
  applying: "Applying",
  has_offer: "Has an offer",
  not_now: "Not right now",
  callback: "Call back",
  not_interested: "Not interested",
  wrong_person: "Wrong person",
  other: "Spoke, other",
};

export const SPOKE_WITH = ["owner", "manager", "other"] as const;
export type SpokeWith = (typeof SPOKE_WITH)[number];
export const SPOKE_WITH_LABEL: Record<SpokeWith, string> = {
  owner: "Owner",
  manager: "Manager",
  other: "Someone else",
};

export type ConversationSource = "logged" | "email" | "start_application" | "backfill";

export type Conversation = {
  id: number;
  engine_lead_id: number | null;
  application_id: string | null;
  rep_slug: string | null;
  logged_by_name: string | null;
  spoke_with: SpokeWith | null;
  person_name: string | null;
  outcome: Outcome;
  note: string | null;
  callback_on: string | null;
  source: ConversationSource;
  email_kind: string | null;
  happened_at: string;
};

export const CONVERSATION_COLUMNS =
  "id,engine_lead_id,application_id,rep_slug,logged_by_name,spoke_with,person_name,outcome,note,callback_on,source,email_kind,happened_at";

/** What a row says about how it was recorded, after the outcome. */
export function sourceLine(c: Pick<Conversation, "source" | "email_kind">): string {
  const sent = c.email_kind ? `, then sent "${EMAIL_SHORT[c.email_kind] ?? c.email_kind}"` : "";
  if (c.source === "start_application") return "Filled in the application together";
  if (c.source === "email") return `Logged when the email went${sent}`;
  if (c.source === "backfill")
    return c.email_kind
      ? `From an email sent before this log ("${EMAIL_SHORT[c.email_kind] ?? c.email_kind}")`
      : "From the lead's notes, before this log";
  return `We spoke${sent}`;
}

const EMAIL_SHORT: Record<string, string> = {
  apply: "The application",
  thanks: "Thanks for your time",
  later: "Not right now",
  options: "Wants options first",
  offer: "Has an offer",
};

/** One row to insert from the We spoke form; the database stamps who (auth.uid()), when and the rep. */
export function conversationInsert(o: {
  leadId?: number | null;
  fileId?: string | null;
  spokeWith: SpokeWith | null;
  personName: string;
  outcome: Outcome;
  note: string;
  callbackOn: string | null;
}) {
  return {
    ...(o.leadId ? { engine_lead_id: o.leadId } : {}),
    ...(o.fileId ? { application_id: o.fileId } : {}),
    spoke_with: o.spokeWith,
    person_name: o.personName.trim().slice(0, 120) || null,
    outcome: o.outcome,
    note: o.note.trim().slice(0, 2000) || null,
    callback_on: o.outcome === "callback" && o.callbackOn ? o.callbackOn : null,
    source: "logged" as const,
  };
}
