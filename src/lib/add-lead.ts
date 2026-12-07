/**
 * Add a lead by hand (supabase/migrations/20261207150000_add_lead_by_hand.sql). The database finds
 * what's already in Lamp and refuses a second lead with the same phone or email; this file only
 * shapes what the rep typed and words what came back.
 */

export type LeadMatch = {
  /** null when the lead isn't the caller's to open */
  id: number | null;
  name: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  status: string | null;
  rep_name: string | null;
  can_open: boolean;
  matched_on: "phone" | "email" | "name";
};

export type AddLeadResult =
  | { result: "added"; id: number }
  | { result: "exists"; id: number }
  | { result: "taken"; rep_name: string | null }
  | { result: "invalid"; message: string };

export type NewLead = {
  name: string;
  phone: string;
  email: string;
  contactName: string;
  city: string;
  state: string;
  industry: string;
};

export const EMPTY_LEAD: NewLead = {
  name: "",
  phone: "",
  email: "",
  contactName: "",
  city: "",
  state: "",
  industry: "",
};

/** The last 10 digits, the way the database compares numbers. */
export function phone10(p: string): string {
  return p.replace(/\D/g, "").slice(-10);
}

/** Is there enough typed to look anything up? The same thresholds as find_lead_matches. */
export function worthSearching(l: Pick<NewLead, "name" | "phone" | "email">): boolean {
  return (
    l.name.trim().length >= 3 || phone10(l.phone).length === 10 || /\S@\S/.test(l.email.trim())
  );
}

/** Enough to add: a business name and a whole phone number. */
export function readyToAdd(l: Pick<NewLead, "name" | "phone">): boolean {
  return l.name.trim().length >= 2 && phone10(l.phone).length === 10;
}

/** A match that blocks adding: the same phone or email is already in Lamp. */
export function blocksAdd(m: Pick<LeadMatch, "matched_on">): boolean {
  return m.matched_on === "phone" || m.matched_on === "email";
}

/** The line under a lead the rep can't open. */
export function takenLine(repName: string | null): string {
  return repName
    ? `Already in Lamp, with ${repName}. Ask an admin if it should be yours.`
    : "Already in Lamp, with another rep. Ask an admin if it should be yours.";
}

export function matchedWord(m: LeadMatch["matched_on"]): string {
  return m === "phone" ? "Same phone" : m === "email" ? "Same email" : "Similar name";
}
