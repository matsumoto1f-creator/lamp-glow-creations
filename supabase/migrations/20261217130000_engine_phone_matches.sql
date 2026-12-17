-- Item 7 of Stevie's build list (2026-12-17): every lead the engine pushes is checked against the
-- phone numbers already in the portal, and a match is flagged, not added as new.
--
-- engine_phone_matches(keys) takes phone numbers reduced to their last ten digits and returns
-- every engine lead (its phone or its contact's phone), website lead and file that has one of them.
-- The push (engine-push.server.ts) holds back a lead that matches anything other than itself and
-- lists it in its answer as matched. Read-only; only the site's server may call it.

create or replace function public.engine_phone_matches(_keys text[])
returns table (phone_key text, kind text, label text, source text, source_key text)
language sql
stable
security definer
set search_path = public
as $$
  with k as (select distinct x as key from unnest(coalesce(_keys, '{}')) x where x ~ '^\d{10}$')
  select right(regexp_replace(e.phone, '\D', '', 'g'), 10), 'engine lead', e.name, e.source, e.source_key
  from public.engine_leads e
  where right(regexp_replace(coalesce(e.phone, ''), '\D', '', 'g'), 10) in (select key from k)
  union all
  select right(regexp_replace(e.contact_phone, '\D', '', 'g'), 10), 'engine lead', e.name, e.source, e.source_key
  from public.engine_leads e
  where right(regexp_replace(coalesce(e.contact_phone, ''), '\D', '', 'g'), 10) in (select key from k)
  union all
  select right(regexp_replace(l.phone, '\D', '', 'g'), 10), 'website lead', l.first_name, null, null
  from public.leads l
  where right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) in (select key from k)
  union all
  select right(regexp_replace(a.phone, '\D', '', 'g'), 10), 'file', coalesce(a.business_name, a.first_name), null, null
  from public.applications a
  where right(regexp_replace(coalesce(a.phone, ''), '\D', '', 'g'), 10) in (select key from k);
$$;

revoke all on function public.engine_phone_matches(text[]) from public, anon, authenticated;
grant execute on function public.engine_phone_matches(text[]) to service_role;
