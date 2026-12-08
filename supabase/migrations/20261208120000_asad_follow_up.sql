-- Follow-up (2026-12-08): a seven-touch, fifteen-business-day cadence for Asad's own leads.
-- Day 1 email, 2 call, 4 email, 6 call + voicemail, 9 email, 11 call + voicemail, 15 last call.
--
-- Asad's account only. Every table and function here answers to one person: the user who holds the
-- rep seat 'asad'. Other admins, Stevie included, cannot read or change any of it, and nothing here
-- sends anything: email touches are the engine's emails, which still wait for Asad's approval.
-- No announcement: Asad asked that nobody else is told.

-- Whether the caller is the follow-up owner (the user on the rep seat 'asad').
create or replace function public.is_follow_up_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.reps where slug = 'asad' and user_id = auth.uid());
$$;
revoke all on function public.is_follow_up_owner() from public, anon;
grant execute on function public.is_follow_up_owner() to authenticated, service_role;

-- A lead on the cadence: the day it started (touch 1), and when and why it stopped.
create table if not exists public.follow_up_leads (
  engine_lead_id bigint primary key references public.engine_leads (id) on delete cascade,
  started_on date not null,
  stopped_at timestamptz,
  stop_reason text check (stop_reason is null or stop_reason in
    ('talked', 'replied', 'do_not_contact', 'status', 'finished', 'removed')),
  created_at timestamptz not null default now()
);

-- One row per touch Asad marked: what happened.
create table if not exists public.follow_up_touches (
  id bigint generated always as identity primary key,
  engine_lead_id bigint not null references public.follow_up_leads (engine_lead_id) on delete cascade,
  touch smallint not null check (touch between 1 and 7),
  outcome text not null check (outcome in ('sent', 'voicemail', 'no_answer', 'talked', 'skipped')),
  note text check (note is null or char_length(note) <= 500),
  done_at timestamptz not null default now(),
  unique (engine_lead_id, touch)
);

-- The secret in Asad's calendar feed link (Google Calendar subscribes to it).
create table if not exists public.follow_up_feed (
  owner uuid primary key references auth.users (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{32,80}$'),
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['follow_up_leads', 'follow_up_touches', 'follow_up_feed'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists "Follow-up owner only" on public.%I', t);
    execute format(
      'create policy "Follow-up owner only" on public.%I for all to authenticated '
      'using ((select public.is_follow_up_owner())) with check ((select public.is_follow_up_owner()))', t);
  end loop;
end $$;

-- Only the owner's own leads go on the cadence.
drop policy if exists "Follow-up: own leads only" on public.follow_up_leads;
create policy "Follow-up: own leads only" on public.follow_up_leads
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.engine_leads l
                      where l.id = engine_lead_id and l.rep_slug = 'asad'));

-- The feed row is the owner's own.
drop policy if exists "Follow-up feed is the owner's" on public.follow_up_feed;
create policy "Follow-up feed is the owner's" on public.follow_up_feed
  as restrictive for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

-- The engine emails sent to the owner's cadence leads since each lead started. engine_outbox is
-- closed to everyone but the server, so this reads it for the owner only, and only the lead id,
-- how many went out and when the last one did.
create or replace function public.follow_up_sent_emails()
returns table (engine_lead_id bigint, sent integer, last_sent_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select f.engine_lead_id, count(o.id)::int, max(o.sent_at)
  from public.follow_up_leads f
  join public.engine_leads l on l.id = f.engine_lead_id
  join public.engine_outbox o
    on o.status = 'sent'
   and o.sent_at >= f.started_on::timestamptz - interval '1 day'
   and lower(o.to_email) in (lower(coalesce(l.email, '')), lower(coalesce(l.contact_email, '')))
  where public.is_follow_up_owner()
  group by f.engine_lead_id;
$$;
revoke all on function public.follow_up_sent_emails() from public, anon;
grant execute on function public.follow_up_sent_emails() to authenticated;

-- The same counts for the calendar feed, which Google fetches without signing in: the server only
-- (service role), after it has checked the feed's secret and that its owner holds the seat 'asad'.
create or replace function public.follow_up_sent_counts()
returns table (engine_lead_id bigint, sent integer, last_sent_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select f.engine_lead_id, count(o.id)::int, max(o.sent_at)
  from public.follow_up_leads f
  join public.engine_leads l on l.id = f.engine_lead_id
  join public.engine_outbox o
    on o.status = 'sent'
   and o.sent_at >= f.started_on::timestamptz - interval '1 day'
   and lower(o.to_email) in (lower(coalesce(l.email, '')), lower(coalesce(l.contact_email, '')))
  group by f.engine_lead_id;
$$;
revoke all on function public.follow_up_sent_counts() from public, anon, authenticated;
grant execute on function public.follow_up_sent_counts() to service_role;
