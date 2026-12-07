-- Add a lead by hand (Asad, 2026-12-07): "they want to be able to manually add leads, but if a lead
-- is already in the database it should just bring it up for them to click on. If they type in info
-- that doesn't exist it'll allow them to add the lead manually."
--
-- Two functions, both for signed-in staff only:
--
--   find_lead_matches(name, phone, email): what's already in Lamp as they type.
--     * Leads the caller can already open (their own; an admin's: every lead outside someone
--       else's private book) match on phone, email or part of the business name, with details.
--     * A lead the caller can't open matches only on the exact phone or email they typed, and comes
--       back with no details at all: just "already in Lamp", and the rep's name unless that rep
--       keeps a private book. Typing a business name never reveals someone else's lead.
--
--   add_lead_by_hand(...): adds it, after checking again here, under a lock, that no lead has that
--     phone or email (whoever's it is). A rep's lead is theirs; an admin picks the rep, or keeps
--     it. Added as Tier A, status New, so it sits in the rep's dial-first list.
--
-- Run once in the SQL editor; running it again is safe.

-- the last 10 digits of a US number, whatever way it was typed: (555) 010-1234, 1-555-010-1234 ...
create or replace function public.phone10(_p text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select nullif(right(regexp_replace(coalesce(_p, ''), '\D', '', 'g'), 10), '');
$$;

create index if not exists engine_leads_phone10_idx on public.engine_leads (public.phone10(phone));
create index if not exists engine_leads_contact_phone10_idx
  on public.engine_leads (public.phone10(contact_phone));
create index if not exists engine_leads_email_lower_idx on public.engine_leads (lower(email));
create index if not exists engine_leads_contact_email_lower_idx
  on public.engine_leads (lower(contact_email));

-- Can the signed-in person open this lead on the portal? The same rule as the table's own policies:
-- an admin, or the lead's rep; and never a lead in someone else's private book.
create or replace function public.can_open_engine_lead(_rep text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_staff()
     and (public.has_role('admin') or (_rep is not null and _rep = public.current_rep_slug()))
     and not public.rep_book_hidden(_rep);
$$;

revoke all on function public.can_open_engine_lead(text) from public, anon;
grant execute on function public.can_open_engine_lead(text) to authenticated, service_role;

create or replace function public.find_lead_matches(
  _name text default null,
  _phone text default null,
  _email text default null
)
returns table (
  id bigint,
  name text,
  city text,
  state text,
  phone text,
  status text,
  rep_name text,
  can_open boolean,
  matched_on text
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  p text := public.phone10(_phone);
  e text := nullif(lower(trim(coalesce(_email, ''))), '');
  n text := nullif(trim(coalesce(_name, '')), '');
begin
  if not public.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  -- a phone match needs the whole number; a name needs at least 3 letters
  if p is not null and length(p) < 10 then p := null; end if;
  if n is not null and length(n) < 3 then n := null; end if;
  if e is not null and position('@' in e) = 0 then e := null; end if;
  if p is null and e is null and n is null then return; end if;
  -- % and _ typed in a name are letters, not wildcards
  if n is not null then n := replace(replace(replace(n, '\', '\\'), '%', '\%'), '_', '\_'); end if;

  return query
  with hits as (
    select l.*,
           case
             when p is not null and (public.phone10(l.phone) = p or public.phone10(l.contact_phone) = p)
               then 'phone'
             when e is not null and (lower(l.email) = e or lower(l.contact_email) = e) then 'email'
             else 'name'
           end as why,
           public.can_open_engine_lead(l.rep_slug) as open_ok
    from public.engine_leads l
    where (p is not null and (public.phone10(l.phone) = p or public.phone10(l.contact_phone) = p))
       or (e is not null and (lower(l.email) = e or lower(l.contact_email) = e))
       or (n is not null and l.name ilike '%' || n || '%')
  )
  select
    case when h.open_ok then h.id end,
    case when h.open_ok then h.name end,
    case when h.open_ok then h.city end,
    case when h.open_ok then h.state end,
    case when h.open_ok then h.phone end,
    case when h.open_ok then h.status end,
    case when h.open_ok or not public.rep_book_hidden(h.rep_slug)
         then (select r.name from public.reps r where r.slug = h.rep_slug) end,
    h.open_ok,
    h.why
  from hits h
  -- someone else's lead shows only for the exact phone or email typed, never for a name
  where h.open_ok or h.why in ('phone', 'email')
  order by (h.why <> 'name') desc, h.open_ok desc, h.name
  limit 8;
end;
$$;

revoke all on function public.find_lead_matches(text, text, text) from public, anon;
grant execute on function public.find_lead_matches(text, text, text) to authenticated, service_role;

create or replace function public.add_lead_by_hand(
  _name text,
  _phone text,
  _email text default null,
  _contact_name text default null,
  _city text default null,
  _state text default null,
  _industry text default null,
  _rep_slug text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p text := public.phone10(_phone);
  e text := nullif(lower(trim(coalesce(_email, ''))), '');
  n text := nullif(trim(coalesce(_name, '')), '');
  st text := nullif(upper(trim(coalesce(_state, ''))), '');
  me text := public.current_rep_slug();
  who text;
  rep text;
  dup record;
  new_id bigint;
begin
  if not public.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  if n is null or length(n) < 2 or length(n) > 200 then
    return jsonb_build_object('result', 'invalid', 'message', 'Type the business name.');
  end if;
  if p is null or length(p) <> 10 then
    return jsonb_build_object('result', 'invalid', 'message', 'Type their 10-digit phone number.');
  end if;
  if e is not null and (length(e) > 200 or e !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$') then
    return jsonb_build_object('result', 'invalid', 'message', 'That email doesn''t look right.');
  end if;
  if st is not null and st !~ '^[A-Z]{2}$' then
    return jsonb_build_object('result', 'invalid', 'message', 'Use the two-letter state, like NY.');
  end if;

  -- whose lead it is: a rep's own; an admin's pick, or their own
  if public.has_role('admin') then
    rep := coalesce(nullif(trim(coalesce(_rep_slug, '')), ''), me);
    if rep is not null and not exists (select 1 from public.reps r where r.slug = rep) then
      return jsonb_build_object('result', 'invalid', 'message', 'Pick a rep from the list.');
    end if;
  else
    rep := me;
    if rep is null then
      return jsonb_build_object('result', 'invalid',
        'message', 'Your sign-in isn''t linked to a rep yet. Ask an admin.');
    end if;
  end if;

  -- one add per number at a time, so two people adding the same business can't both get in
  perform pg_advisory_xact_lock(hashtext('add_lead_by_hand:' || p));

  select l.id, l.rep_slug into dup
  from public.engine_leads l
  where public.phone10(l.phone) = p or public.phone10(l.contact_phone) = p
     or (e is not null and (lower(l.email) = e or lower(l.contact_email) = e))
  order by l.id
  limit 1;
  if found then
    if public.can_open_engine_lead(dup.rep_slug) then
      return jsonb_build_object('result', 'exists', 'id', dup.id);
    end if;
    return jsonb_build_object('result', 'taken', 'rep_name',
      case when public.rep_book_hidden(dup.rep_slug) then null
           else (select r.name from public.reps r where r.slug = dup.rep_slug) end);
  end if;

  select coalesce(nullif(r.name, ''), pr.full_name, 'staff') into who
  from (select 1) x
  left join public.reps r on r.slug = me
  left join public.profiles pr on pr.id = auth.uid();

  insert into public.engine_leads (
    source, source_key, name, phone, email, city, state, industry, tier, status, reason, notes,
    rep_slug, first_found, contact_name
  ) values (
    'manual', 'manual:' || p, n, p, e, nullif(trim(coalesce(_city, '')), ''), st,
    nullif(trim(coalesce(_industry, '')), ''), 'A', 'new', 'Added by hand by ' || who, '',
    rep, current_date, left(nullif(trim(coalesce(_contact_name, '')), ''), 120)
  )
  returning engine_leads.id into new_id;

  return jsonb_build_object('result', 'added', 'id', new_id);
end;
$$;

revoke all on function public.add_lead_by_hand(text, text, text, text, text, text, text, text)
  from public, anon;
grant execute on function public.add_lead_by_hand(text, text, text, text, text, text, text, text)
  to authenticated, service_role;

notify pgrst, 'reload schema';

select public.announce(
  'New: add a lead by hand',
  'On Engine leads, press Add a lead and type the business, phone or email. If it''s already in Lamp it comes up to open; if not, add it and it''s yours, in Tier A.',
  '/staff?view=engine',
  'all'
);
