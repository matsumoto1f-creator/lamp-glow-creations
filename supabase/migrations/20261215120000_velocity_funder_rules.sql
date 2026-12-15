-- Velocity Capital Group's guidelines (Stevie's email of 2026-12-14) and the four rules the funder
-- list couldn't hold yet: negative days a month, deposits a month, share of revenue already
-- going to other advances (holdback), and the owners' combined ownership. All four are
-- optional per funder; a funder with none set matches exactly as before.
--
--   1. funders gains max_negative_days, min_deposit_count, max_holdback_pct,
--      min_ownership_pct and cc_emails (copied on every submission to that funder).
--   2. _funder_matches() reads the bank-statement figures (statement_reports) for the first
--      three and the owners on the application for the fourth. A shortfall blocks only when
--      the figures were confirmed by a person or every statement reconciled; otherwise it
--      shows as a check for the rep.
--   3. Velocity is added once, inactive for auto-send, unless a funder named like Velocity
--      already exists (then nothing is touched). Min and max funding and positions are left
--      blank until Stevie's call with them.
--   4. A quick-apply industry answer is matched by its full label (Auto repair, not auto).

alter table public.funders
  add column if not exists max_negative_days integer check (max_negative_days is null or max_negative_days >= 0),
  add column if not exists min_deposit_count integer check (min_deposit_count is null or min_deposit_count >= 0),
  add column if not exists max_holdback_pct numeric(5, 2) check (max_holdback_pct is null or max_holdback_pct between 0 and 100),
  add column if not exists min_ownership_pct numeric(5, 2) check (min_ownership_pct is null or min_ownership_pct between 0 and 100),
  add column if not exists cc_emails text[] not null default '{}';

create or replace function public._funder_matches(_application_id uuid)
returns table (
  funder_id uuid,
  funder_name text,
  submission_email text,
  auto_send boolean,
  already_sent boolean,
  eligible boolean,
  blockers text[],
  checks text[]
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  a public.applications;
  d public.application_details;
  dep_lo numeric; dep_hi numeric;
  tib_lo numeric; tib_hi numeric;
  fico_lo numeric; fico_hi numeric;
  amt_lo numeric; amt_hi numeric;
  v numeric;
  st text;
  ind text;
  pos int;
  f public.funders;
  b text[];
  c text[];
  sr jsonb;
  sr_trusted boolean;
  sr_months numeric;
  neg numeric;
  dcount numeric;
  hold numeric;
  own numeric;
begin
  select * into a from public.applications where id = _application_id;
  if a.id is null then
    return;
  end if;
  select * into d from public.application_details where application_id = _application_id;

  -- Monthly deposits: the full application's figure, else the quick-apply bucket.
  v := public._num(d.business ->> 'monthly_revenue');
  if v is not null and v > 0 then
    dep_lo := v; dep_hi := v;
  else
    case a.answers ->> 'revenue'
      when 'lt-20k' then dep_lo := 0; dep_hi := 19999;
      when '20-50k' then dep_lo := 20000; dep_hi := 50000;
      when '50-100k' then dep_lo := 50000; dep_hi := 100000;
      when '100-250k' then dep_lo := 100000; dep_hi := 250000;
      when '250k-plus' then dep_lo := 250000; dep_hi := null;
      else null;
    end case;
  end if;

  -- Months in business: from the start date, else the bucket.
  if nullif(d.business ->> 'start_date', '') is not null then
    begin
      v := (extract(year from age(current_date, (d.business ->> 'start_date')::date)) * 12
            + extract(month from age(current_date, (d.business ->> 'start_date')::date)));
      tib_lo := v; tib_hi := v;
    exception when others then
      tib_lo := null; tib_hi := null;
    end;
  end if;
  if tib_lo is null then
    case a.answers ->> 'tib'
      when 'lt-6m' then tib_lo := 0; tib_hi := 5;
      when '6-12m' then tib_lo := 6; tib_hi := 12;
      when '1-2y' then tib_lo := 12; tib_hi := 24;
      when '2-5y' then tib_lo := 24; tib_hi := 60;
      when '5y-plus' then tib_lo := 60; tib_hi := null;
      else null;
    end case;
  end if;

  -- Credit: the lowest score any owner gave, else the bucket.
  select min(public._num(o ->> 'credit')) into v
  from jsonb_array_elements(coalesce(d.owners, '[]'::jsonb)) o
  where public._num(o ->> 'credit') between 300 and 850;
  if v is not null then
    fico_lo := v; fico_hi := v;
  else
    case a.answers ->> 'credit'
      when 'lt-550' then fico_lo := 300; fico_hi := 549;
      when '550-649' then fico_lo := 550; fico_hi := 649;
      when '650-699' then fico_lo := 650; fico_hi := 699;
      when '700-plus' then fico_lo := 700; fico_hi := 850;
      else null;
    end case;
  end if;

  -- Amount requested.
  v := coalesce(public._num(d.request ->> 'amount'), a.amount_requested);
  if v is not null and v > 0 then
    amt_lo := v; amt_hi := v;
  else
    case a.answers ->> 'amount'
      when 'lt-25k' then amt_lo := 0; amt_hi := 25000;
      when '25-50k' then amt_lo := 25000; amt_hi := 50000;
      when '50-100k' then amt_lo := 50000; amt_hi := 100000;
      when '100-250k' then amt_lo := 100000; amt_hi := 250000;
      when '250k-plus' then amt_lo := 250000; amt_hi := null;
      else null;
    end case;
  end if;

  st := upper(nullif(trim(d.business ->> 'state'), ''));
  -- Industry: the full application's label, else the quick-apply answer spelled out the same
  -- way (application-details.ts QUICK_INDUSTRY), so a short id like 'auto' can't match an
  -- excluded term such as 'auto sales'.
  ind := lower(coalesce(
    nullif(trim(d.business ->> 'industry'), ''),
    case a.answers ->> 'industry'
      when 'restaurant' then 'Restaurant or bar'
      when 'trucking' then 'Transportation or trucking'
      when 'construction' then 'Construction or contracting'
      when 'retail' then 'Retail store'
      when 'beauty' then 'Beauty, salon or barber'
      when 'auto' then 'Auto repair'
      when 'medical' then 'Healthcare, medical or dental'
      when 'other' then null
      else nullif(trim(a.answers ->> 'industry'), '')
    end
  ));

  -- Open positions: balances still owed on another advance.
  if d.application_id is not null then
    select count(*) into pos
    from jsonb_array_elements(coalesce(d.balances, '[]'::jsonb)) x
    where coalesce(public._num(x ->> 'current'), 0) > 0 or coalesce(public._num(x ->> 'payment'), 0) > 0;
  end if;

  -- Bank statements: the confirmed figures, else the computed ones. A shortfall only blocks
  -- when a person confirmed the figures or every statement reconciled; otherwise it is a check.
  select coalesce(s.confirmed, s.figures), (s.confirmed is not null)
  into sr, sr_trusted
  from public.statement_reports s where s.application_id = _application_id;
  if sr is not null then
    sr_trusted := sr_trusted or coalesce((sr ->> 'verified')::boolean, false);
    sr_months := nullif(public._num(sr ->> 'months'), 0);
    neg := public._num(sr ->> 'negative_days');
    dcount := public._num(sr ->> 'avg_deposit_count');
    hold := public._num(sr ->> 'holdback');
  end if;

  -- Ownership: what the owners on the application hold together.
  select sum(public._num(o ->> 'ownership')) into own
  from jsonb_array_elements(coalesce(d.owners, '[]'::jsonb)) o
  where public._num(o ->> 'ownership') between 0 and 100;

  for f in select * from public.funders where active order by name loop
    b := '{}';
    c := '{}';

    if f.submission_email is null or f.submission_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      b := array_append(b, ('no submission email on the funder')::text);
    end if;

    if f.min_monthly_deposits is not null then
      if dep_lo is null then
        c := array_append(c, (format('no monthly deposits on file (minimum $%s)', to_char(f.min_monthly_deposits, 'FM999,999,999')))::text);
      elsif dep_lo >= f.min_monthly_deposits then
        null;
      elsif dep_hi is not null and dep_hi < f.min_monthly_deposits then
        b := array_append(b, (format('deposits under the $%s monthly minimum', to_char(f.min_monthly_deposits, 'FM999,999,999')))::text);
      else
        c := array_append(c, (format('deposits may be under the $%s monthly minimum: check the statements', to_char(f.min_monthly_deposits, 'FM999,999,999')))::text);
      end if;
    end if;

    if f.min_months_in_business is not null then
      if tib_lo is null then
        c := array_append(c, (format('no time in business on file (minimum %s months)', f.min_months_in_business))::text);
      elsif tib_lo >= f.min_months_in_business then
        null;
      elsif tib_hi is not null and tib_hi < f.min_months_in_business then
        b := array_append(b, (format('under %s months in business', f.min_months_in_business))::text);
      else
        c := array_append(c, (format('may be under %s months in business', f.min_months_in_business))::text);
      end if;
    end if;

    if f.min_credit_score is not null then
      if fico_lo is null then
        c := array_append(c, (format('no credit score on file (minimum %s)', f.min_credit_score))::text);
      elsif fico_lo >= f.min_credit_score then
        null;
      elsif fico_hi is not null and fico_hi < f.min_credit_score then
        b := array_append(b, (format('credit under %s', f.min_credit_score))::text);
      else
        c := array_append(c, (format('credit may be under %s', f.min_credit_score))::text);
      end if;
    end if;

    if f.min_amount is not null and amt_hi is not null and amt_hi < f.min_amount then
      b := array_append(b, (format('asks for less than the $%s minimum', to_char(f.min_amount, 'FM999,999,999')))::text);
    end if;
    if f.max_amount is not null and amt_lo is not null and amt_lo > f.max_amount then
      b := array_append(b, (format('asks for more than the $%s maximum', to_char(f.max_amount, 'FM999,999,999')))::text);
    end if;

    if st is not null and exists (select 1 from unnest(f.states_excluded) s where upper(trim(s)) = st) then
      b := array_append(b, (format('does not fund in %s', st))::text);
    elsif st is null and coalesce(array_length(f.states_excluded, 1), 0) > 0 then
      c := array_append(c, ('no business state on file')::text);
    end if;

    if ind is not null and exists (
      select 1 from unnest(f.industries_excluded) x
      where length(trim(x)) > 0 and (ind like '%' || lower(trim(x)) || '%' or lower(trim(x)) like '%' || ind || '%')
    ) then
      b := array_append(b, (format('does not fund %s', ind))::text);
    end if;

    if f.max_positions is not null then
      if pos is null then
        c := array_append(c, (format('open positions unknown (maximum %s)', f.max_positions))::text);
      elsif pos > f.max_positions then
        b := array_append(b, (format('%s open positions, maximum %s', pos, f.max_positions))::text);
      end if;
    end if;

    if f.max_negative_days is not null then
      if neg is null then
        c := array_append(c, (format('negative days unknown: check the statements (maximum %s a month)', f.max_negative_days))::text);
      elsif neg <= f.max_negative_days then
        null;
      elsif sr_months is not null and neg / sr_months > f.max_negative_days then
        if sr_trusted then
          b := array_append(b, (format('about %s negative days a month, maximum %s', round(neg / sr_months, 1), f.max_negative_days))::text);
        else
          c := array_append(c, (format('about %s negative days a month, maximum %s: statements not confirmed', round(neg / sr_months, 1), f.max_negative_days))::text);
        end if;
      else
        c := array_append(c, (format('%s negative days over %s months: check no month has more than %s', neg, coalesce(sr_months, 0), f.max_negative_days))::text);
      end if;
    end if;

    if f.min_deposit_count is not null then
      if dcount is null then
        c := array_append(c, (format('deposit count unknown: check the statements (minimum %s a month)', f.min_deposit_count))::text);
      elsif dcount >= f.min_deposit_count then
        null;
      elsif sr_trusted then
        b := array_append(b, (format('about %s deposits a month, minimum %s', dcount, f.min_deposit_count))::text);
      else
        c := array_append(c, (format('about %s deposits a month, minimum %s: statements not confirmed', dcount, f.min_deposit_count))::text);
      end if;
    end if;

    if f.max_holdback_pct is not null then
      if hold is null then
        c := array_append(c, (format('holdback unknown: check the statements (maximum %s%%)', trim_scale(f.max_holdback_pct)))::text);
      elsif hold * 100 <= f.max_holdback_pct then
        null;
      elsif sr_trusted then
        b := array_append(b, (format('open positions take about %s%% of revenue, maximum %s%%', round(hold * 100), trim_scale(f.max_holdback_pct)))::text);
      else
        c := array_append(c, (format('open positions may take about %s%% of revenue, maximum %s%%: statements not confirmed', round(hold * 100), trim_scale(f.max_holdback_pct)))::text);
      end if;
    end if;

    if f.min_ownership_pct is not null then
      if own is null then
        c := array_append(c, (format('ownership not on file (minimum %s%%)', trim_scale(f.min_ownership_pct)))::text);
      elsif own < f.min_ownership_pct then
        b := array_append(b, (format('owners on the application hold %s%%, minimum %s%%', trim_scale(own), trim_scale(f.min_ownership_pct)))::text);
      end if;
    end if;

    funder_id := f.id;
    funder_name := f.name;
    submission_email := f.submission_email;
    auto_send := f.auto_send;
    already_sent := exists (
      select 1 from public.submissions s where s.application_id = _application_id and s.funder_id = f.id
    );
    eligible := coalesce(array_length(b, 1), 0) = 0;
    blockers := b;
    checks := c;
    return next;
  end loop;
end;
$$;
revoke all on function public._funder_matches(uuid) from public, anon, authenticated;
grant execute on function public._funder_matches(uuid) to service_role;

insert into public.funders (
  name, type, active, auto_send,
  min_monthly_deposits, min_credit_score, min_months_in_business,
  max_negative_days, min_deposit_count, max_holdback_pct, min_ownership_pct,
  industries_excluded,
  contact_name, contact_email, submission_email, cc_emails, notes
)
select
  'Velocity Capital Group', 'direct', true, false,
  20000, 500, 8,
  3, 5, 30, 51,
  array['law firm', 'attorney', 'lending', 'lender', 'marijuana', 'cannabis', 'dispensary',
        'auto sales', 'car dealer', 'dealership', 'religious', 'church', 'real estate', 'trucking',
        'gas station', 'vape'],
  'Ashleigh', 'ashleigh@velocitycg.com', 'subs@velocitycg.com', array['ashleigh@velocitycg.com'],
  'Guidelines from Stevie''s email of 2026-12-14. Automatic decline, not checked here: open bankruptcy, tax lien or judgment over $200k, bad history with another MCA funder, altered documents, under 3 deposits a month, under $20k deposits, credit under 480. Min and max funding and positions: after the 2026-12-15 call.'
where not exists (select 1 from public.funders where name ilike '%velocity%');
