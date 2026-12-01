-- A rep's private book (Asad, 2026-12-01: "make sure stevie can only see leads that arent assigned
-- to me", then: leads only, hidden from every other admin).
--
-- reps.private_book: when on, that rep's leads are visible to that rep alone. Other admins (and
-- every other rep, who could not see them anyway) no longer see them on the portal: engine leads,
-- website leads, application links, and the calendar items for them. Files (applications, their
-- documents and offers) are NOT covered: admins still see those, so they can go to funders.
--
-- How: one RESTRICTIVE policy per verb on each table, layered on top of the existing rules, so it
-- can only take rows away, never add any. Reassigning a lead TO a private rep is still allowed
-- (the admin then stops seeing it). Merchants and Lamp's own server (service key) are unaffected;
-- the rule only applies to signed-in staff.
--
-- Note: whoever administers Lamp's database itself (Lovable Cloud's table view, the SQL editor)
-- still sees every row. This rule governs the portal, not the database owner.
--
-- Turned on for Asad. Run once in the SQL editor; running it again is safe.

alter table public.reps add column if not exists private_book boolean not null default false;

create or replace function public.rep_book_hidden(_rep text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _rep is not null
     and public.is_staff()
     and exists (
       select 1 from public.reps r
       where r.slug = _rep and r.private_book and r.user_id is distinct from auth.uid()
     );
$$;

revoke all on function public.rep_book_hidden(text) from public, anon;
grant execute on function public.rep_book_hidden(text) to authenticated, service_role;

do $$
declare
  t text;
begin
  foreach t in array array['engine_leads', 'leads', 'application_invites', 'calendar_items'] loop
    execute format('drop policy if exists "Private rep book: read" on public.%I', t);
    execute format('drop policy if exists "Private rep book: change" on public.%I', t);
    execute format('drop policy if exists "Private rep book: remove" on public.%I', t);
    execute format(
      'create policy "Private rep book: read" on public.%I as restrictive for select to authenticated '
      'using (not public.rep_book_hidden(rep_slug))', t);
    execute format(
      'create policy "Private rep book: change" on public.%I as restrictive for update to authenticated '
      'using (not public.rep_book_hidden(rep_slug)) with check (true)', t);
    execute format(
      'create policy "Private rep book: remove" on public.%I as restrictive for delete to authenticated '
      'using (not public.rep_book_hidden(rep_slug))', t);
  end loop;
end;
$$;

update public.reps set private_book = true where slug = 'asad';

-- read-only summary: counts only
select
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'reps' and column_name = 'private_book') as column_present,
  (select count(*) from pg_policies where schemaname = 'public'
     and policyname like 'Private rep book:%') as rules_present,
  (select string_agg(slug, ',') from public.reps where private_book) as private_reps;
