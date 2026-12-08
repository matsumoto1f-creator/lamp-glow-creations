// My follow-ups: the calendar feed Google Calendar subscribes to (GET /api/follow-up/feed?t=...).
// Google fetches it without signing in, so the secret in the link is the key: it is stored in
// follow_up_feed, readable only by its owner, and the feed is served only while that owner still
// holds the rep seat "asad". It lists due and upcoming touches; it changes nothing and sends nothing.
//
// Never import this file from browser code: the route file loads it inside its handler.
import { json, service, SERVICE_KEY, SITE_URL, SUPABASE_URL } from "@/lib/funder-send.server";
import { nyDay } from "@/lib/calendar";
import {
  CADENCE_OWNER,
  icsFeed,
  nextStep,
  type CadenceLead,
  type FeedItem,
  type MarkedTouch,
} from "@/lib/cadence";

const TOKEN = /^[A-Za-z0-9_-]{32,80}$/;

type Lead = {
  id: number;
  name: string | null;
  status: string;
  email: string | null;
  contact_email: string | null;
};

export async function feedGet(request: Request): Promise<Response> {
  if (!SUPABASE_URL() || !SERVICE_KEY())
    return json(500, { error: "The server is missing its database settings." });
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!TOKEN.test(t)) return json(404, { error: "No such feed." });
  const db = service();
  const feed = await db
    .from("follow_up_feed" as never)
    .select("owner")
    .eq("token", t)
    .maybeSingle();
  const owner = (feed.data as { owner: string } | null)?.owner;
  if (feed.error || !owner) return json(404, { error: "No such feed." });
  const seat = await db
    .from("reps")
    .select("slug")
    .eq("user_id", owner)
    .eq("slug", CADENCE_OWNER)
    .maybeSingle();
  if (seat.error || !seat.data) return json(404, { error: "No such feed." });

  const on = await db
    .from("follow_up_leads" as never)
    .select("engine_lead_id,started_on,stopped_at,stop_reason")
    .is("stopped_at", null)
    .limit(2000);
  if (on.error) return json(500, { error: on.error.message });
  const rows = (on.data ?? []) as unknown as {
    engine_lead_id: number;
    started_on: string;
    stopped_at: string | null;
    stop_reason: string | null;
  }[];
  const ids = rows.map((r) => r.engine_lead_id);
  const items: FeedItem[] = [];
  if (ids.length) {
    const [leads, touches, talks] = await Promise.all([
      db.from("engine_leads").select("id,name,status,email,contact_email").in("id", ids),
      db
        .from("follow_up_touches" as never)
        .select("engine_lead_id,touch,outcome,done_at")
        .in("engine_lead_id", ids),
      db
        .from("conversations" as never)
        .select("engine_lead_id,happened_at")
        .in("engine_lead_id", ids)
        .eq("source" as never, "logged" as never),
    ]);
    const err = leads.error ?? touches.error ?? talks.error;
    if (err) return json(500, { error: err.message });
    const byId = new Map(((leads.data ?? []) as Lead[]).map((l) => [l.id, l]));
    const emails = [
      ...new Set(
        [...byId.values()]
          .flatMap((l) => [l.email, l.contact_email])
          .filter((e): e is string => !!e)
          .map((e) => e.toLowerCase()),
      ),
    ];
    const sent = emails.length
      ? await db
          .from("engine_outbox" as never)
          .select("to_email,sent_at")
          .eq("status", "sent")
          .in("to_email", emails)
      : { data: [], error: null };
    if (sent.error) return json(500, { error: sent.error.message });
    const sentRows = (sent.data ?? []) as unknown as { to_email: string; sent_at: string | null }[];
    const marked = (touches.data ?? []) as unknown as (MarkedTouch & { engine_lead_id: number })[];
    const talked = (talks.data ?? []) as unknown as {
      engine_lead_id: number;
      happened_at: string;
    }[];
    const today = nyDay(Date.now());
    for (const r of rows) {
      const l = byId.get(r.engine_lead_id);
      if (!l) continue;
      const since = Date.parse(r.started_on) - 86_400_000;
      const mine = new Set([l.email, l.contact_email].filter(Boolean).map((e) => e!.toLowerCase()));
      const lead: CadenceLead = { id: l.id, status: l.status, ...r };
      const step = nextStep(
        lead,
        marked.filter((m) => m.engine_lead_id === l.id),
        {
          emailsSent: sentRows.filter(
            (s) =>
              mine.has(s.to_email.toLowerCase()) && s.sent_at && Date.parse(s.sent_at) >= since,
          ).length,
          talkedSince: talked.some(
            (c) => c.engine_lead_id === l.id && Date.parse(c.happened_at) >= since,
          ),
        },
        today,
      );
      if (step.state === "stopped") continue;
      items.push({
        leadId: l.id,
        name: l.name ?? "A lead",
        touch: step.touch,
        // a late touch sits on today, so the calendar never hides it in the past
        on: step.state === "due" && step.late ? today : step.on,
        url: `${SITE_URL()}/staff?view=engine&elead=${l.id}`,
      });
    }
  }
  return new Response(icsFeed(items, new Date()), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
