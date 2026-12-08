-- Follow-up: an email reply stops the cadence (2026-12-08).
--
-- A reply to Lamp's email is filed as its own engine lead (source 'email-reply', written by
-- /api/engine/reply, see src/lib/email-replies.ts). Its email is the address Lamp emailed (the engine
-- sends the recipient, not the reply's From), so it ties back to the lead by that address.
-- For each lead on Asad's cadence that is still open:
--   replied_at       the newest email-reply lead with the same address (any capitals), filed on or
--                    after the day before the cadence started; a reply ends the cadence ("Replied").
--                    A reply filed earlier than that does not: the cadence was started after it.
--   do_not_contact   any other lead with the same email or phone is marked do_not_call (an opt-out
--                    reply is filed that way), whenever that happened; ends it ("Do not contact").
-- Like doNotContact() in src/lib/application-links.server.ts (email without capitals, phone by its
-- last ten digits), and broader: it also checks the other lead's contact email and contact phone. A
-- blank email or a phone shorter than ten digits never matches anything.
-- Only leads with a signal come back, so the answer stays small however many leads are open.
--
-- Asad's account only, like the rest of follow-up (20261208120000_asad_follow_up.sql). Run once in
-- the SQL editor; running it again is safe. No announcement: Asad asked that nobody else is told.

-- The signals for every open cadence lead. Server only (service role): the calendar feed reads it
-- after checking the feed's secret and that its owner holds the seat 'asad'.
create or replace function public.follow_up_stop_signals()
returns table (engine_lead_id bigint, replied_at timestamptz, do_not_contact boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.engine_lead_id, s.replied_at, s.do_not_contact
  from (
    select
      f.engine_lead_id,
      (select max(r.pushed_at)
         from public.engine_leads r
        where r.source = 'email-reply'
          and r.pushed_at >= f.started_on::timestamptz - interval '1 day'
          and lower(r.email) in (k.email, k.contact_email)) as replied_at,
      exists (
        select 1
          from public.engine_leads x
         where x.status = 'do_not_call'
           and x.id <> l.id
           and (lower(x.email) in (k.email, k.contact_email)
                or lower(x.contact_email) in (k.email, k.contact_email)
                or public.phone10(x.phone) in (k.phone, k.contact_phone)
                or public.phone10(x.contact_phone) in (k.phone, k.contact_phone))) as do_not_contact
    from public.follow_up_leads f
    join public.engine_leads l on l.id = f.engine_lead_id
    cross join lateral (
      select
        nullif(btrim(lower(l.email)), '') as email,
        nullif(btrim(lower(l.contact_email)), '') as contact_email,
        case when length(public.phone10(l.phone)) = 10 then public.phone10(l.phone) end as phone,
        case when length(public.phone10(l.contact_phone)) = 10
             then public.phone10(l.contact_phone) end as contact_phone
    ) k
    where f.stopped_at is null
  ) s
  where s.replied_at is not null or s.do_not_contact;
$$;
revoke all on function public.follow_up_stop_signals() from public, anon, authenticated;
grant execute on function public.follow_up_stop_signals() to service_role;

-- The same signals for the owner's My follow-ups tab, and nothing for anyone else.
create or replace function public.follow_up_stops()
returns table (engine_lead_id bigint, replied_at timestamptz, do_not_contact boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.engine_lead_id, s.replied_at, s.do_not_contact
  from public.follow_up_stop_signals() s
  where public.is_follow_up_owner();
$$;
revoke all on function public.follow_up_stops() from public, anon;
grant execute on function public.follow_up_stops() to authenticated;
