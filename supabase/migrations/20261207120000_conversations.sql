-- Talked to: every real conversation the team had with a merchant, kept as its own record
-- (Asad, 2026-12-07: "We need to be able to clearly see who we've talked to, not just have
-- everything get lost in the automated stuff if we had real conversations").
--
-- A lead's status keeps only its latest value and "Called" doesn't say anyone picked up, and the
-- "Who you spoke to" and notes boxes are overwritten. So a conversation is now a row of its own:
--   * a rep presses "We spoke" on a lead or a file (source 'logged');
--   * a rep picks an email on a lead's own page right after the call, or presses Start application
--     (source 'email' / 'start_application', written by the site's server);
--   * what the portal already knew before today (source 'backfill'): leads with a contact name or
--     a worked status and notes, and emails a rep picked on a lead's page.
-- Imports, the email engine, reminders and finish emails never write here.
--
-- Who reads a row: staff who can see its lead or file, through those tables' own rules (the
-- exists() checks below run as the caller, so a private rep book stays private). Merchants read
-- nothing. Rows are never edited by staff; only an admin removes one.
--
-- Run once in the SQL editor. Running it again is safe: the table, rules and functions are
-- replaced in place and the backfill skips what it already copied. The announcement at the end is
-- sent each time it runs, so run the whole file only once.

create table if not exists public.conversations (
  id bigint generated always as identity primary key,
  engine_lead_id bigint references public.engine_leads (id) on delete cascade,
  application_id uuid references public.applications (id) on delete cascade,
  rep_slug text references public.reps (slug) on delete set null,
  logged_by uuid references auth.users (id) on delete set null default auth.uid(),
  logged_by_name text,
  spoke_with text check (spoke_with is null or spoke_with in ('owner', 'manager', 'other')),
  person_name text check (person_name is null or char_length(person_name) <= 120),
  outcome text not null default 'other' check (
    outcome in ('interested', 'applying', 'has_offer', 'not_now', 'callback', 'not_interested',
                'wrong_person', 'other')),
  note text check (note is null or char_length(note) <= 2000),
  callback_on date,
  source text not null default 'logged'
    check (source in ('logged', 'email', 'start_application', 'backfill')),
  email_kind text check (email_kind is null or email_kind in ('apply', 'thanks', 'later', 'options', 'offer')),
  invite_id uuid references public.application_invites (id) on delete set null,
  happened_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint conversations_about_something check (engine_lead_id is not null or application_id is not null)
);
create index if not exists conversations_time_idx on public.conversations (happened_at desc);
create index if not exists conversations_lead_idx on public.conversations (engine_lead_id, happened_at desc)
  where engine_lead_id is not null;
create index if not exists conversations_file_idx on public.conversations (application_id, happened_at desc)
  where application_id is not null;
create index if not exists conversations_rep_idx on public.conversations (rep_slug, happened_at desc);

alter table public.conversations enable row level security;
revoke all on public.conversations from anon, authenticated;
grant select, insert, delete on public.conversations to authenticated;
grant all on public.conversations to service_role;

drop policy if exists "Staff read conversations they can see" on public.conversations;
create policy "Staff read conversations they can see" on public.conversations
  for select to authenticated
  using (
    (select public.is_staff())
    and (
      (engine_lead_id is not null
        and exists (select 1 from public.engine_leads l where l.id = engine_lead_id))
      or (application_id is not null
        and exists (select 1 from public.applications a where a.id = application_id))
    )
  );

drop policy if exists "Staff log their own conversations" on public.conversations;
create policy "Staff log their own conversations" on public.conversations
  for insert to authenticated
  with check (
    (select public.is_staff())
    and logged_by = (select auth.uid())
    and source = 'logged'
    and email_kind is null
    and invite_id is null
    and (
      (engine_lead_id is not null
        and exists (select 1 from public.engine_leads l where l.id = engine_lead_id))
      or (application_id is not null
        and exists (select 1 from public.applications a where a.id = application_id))
    )
  );

drop policy if exists "Admins remove conversations" on public.conversations;
create policy "Admins remove conversations" on public.conversations
  for delete to authenticated
  using ((select public.has_role('admin')));

-- Stamps who and when on a row a person logs: the rep is the one logging it (else the lead's or
-- the file's rep), the name is theirs, and the time is now give or take: a call logged late may be
-- dated up to 7 days back, never ahead.
create or replace function public.conversations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source = 'logged' then
    new.created_at := now();
    if new.happened_at > now() + interval '5 minutes' or new.happened_at < now() - interval '7 days' then
      new.happened_at := now();
    end if;
  end if;
  if new.rep_slug is null then
    new.rep_slug := coalesce(
      public.current_rep_slug(new.logged_by),
      (select l.rep_slug from public.engine_leads l where l.id = new.engine_lead_id),
      (select a.rep_slug from public.applications a where a.id = new.application_id));
  end if;
  if new.logged_by is not null then
    new.logged_by_name := coalesce(
      (select r.name from public.reps r where r.user_id = new.logged_by limit 1),
      (select p.full_name from public.profiles p where p.id = new.logged_by limit 1),
      new.logged_by_name);
  end if;
  new.person_name := nullif(btrim(new.person_name), '');
  new.note := nullif(btrim(new.note), '');
  return new;
end;
$$;
revoke all on function public.conversations_before_insert() from public, anon, authenticated;

drop trigger if exists conversations_before_insert on public.conversations;
create trigger conversations_before_insert
  before insert on public.conversations
  for each row execute function public.conversations_before_insert();

-- ---------- what the portal already knew ----------
-- Leads someone clearly spoke with: a contact name, or a worked status with notes. One row per
-- lead, dated when its contact was last saved (else when it was last worked).
insert into public.conversations
  (engine_lead_id, rep_slug, person_name, outcome, note, source, happened_at, logged_by)
select
  l.id,
  l.rep_slug,
  nullif(btrim(l.contact_name), ''),
  case l.status
    when 'qualified' then 'interested'
    when 'callback' then 'callback'
    when 'submitted' then 'applying'
    when 'funded' then 'applying'
    when 'dead' then 'not_interested'
    else 'other'
  end,
  nullif(left(btrim(l.notes), 2000), ''),
  'backfill',
  coalesce(l.contact_updated_at, l.worked_at, l.pushed_at),
  null
from public.engine_leads l
where (
    nullif(btrim(l.contact_name), '') is not null
    or (l.status in ('called', 'callback', 'qualified', 'submitted', 'funded')
        and nullif(btrim(l.notes), '') is not null)
  )
  and not exists (
    select 1 from public.conversations c
    where c.engine_lead_id = l.id and c.source = 'backfill' and c.invite_id is null);

-- Emails a rep picked on a lead's own page: each one went out right after a call.
insert into public.conversations
  (engine_lead_id, rep_slug, outcome, source, email_kind, invite_id, happened_at, logged_by)
select
  i.engine_lead_id,
  i.rep_slug,
  case coalesce(i.email_kind, 'apply')
    when 'apply' then 'applying'
    when 'later' then 'not_now'
    when 'options' then 'interested'
    when 'offer' then 'has_offer'
    else 'other'
  end,
  'backfill',
  coalesce(i.email_kind, 'apply'),
  i.id,
  i.sent_at,
  i.sent_by
from public.application_invites i
where i.engine_lead_id is not null
  and i.sent_by is not null
  and not exists (select 1 from public.conversations c where c.invite_id = i.id);

notify pgrst, 'reload schema';

-- What's new, for everyone on staff
select public.announce(
  'New: Talked to, and each lead''s local time',
  'Press We spoke on a lead or a file after a real conversation: who you spoke to, how it went, a note. Picking an email on a lead''s page or pressing Start application logs it too. Staff > Talked to lists every real conversation, newest first, with no imports or automatic emails in it. Engine leads also shows each lead''s local time and an Open now filter, so you call people while they''re open.',
  null,
  'all');
