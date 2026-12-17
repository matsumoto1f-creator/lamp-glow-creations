-- Three more lenders from Stevie's emails (2026-12-16 and 2026-12-17), in the same shape as
-- Velocity (20261215120000_velocity_funder_rules.sql). Data only: no table or function changes.
--
--   Mint Funding     ISO agreement signed 2026-12-16 (signNow). Source: Ezra's email "Lamp x Mint"
--                    and the attached "Mint Funding ISO Guidelines" (November 2026).
--   Cityview Funding Underwriting guidelines from Jacob's email of 2026-12-16; ISO agreement sent to
--                    Stevie 2026-12-17.
--   River Advance    ISO paperwork received 2026-12-17, not yet completed, and no guidelines yet:
--                    added inactive, with no submission address, so it is never matched or sent to.
--
-- Every lender is added with auto-send off. A lender named like one of these that already
-- exists (for example one Stevie typed in on the Funders page) is left exactly as it is.
--
-- What the matcher cannot check and is kept in notes instead: a higher revenue minimum for some
-- industries, case-by-case industries, "low days", cash or Zelle heavy deposits, stips and pricing.

insert into public.funders (
  name, type, active, auto_send,
  min_amount, max_amount,
  min_monthly_deposits, min_months_in_business,
  min_deposit_count, max_holdback_pct,
  industries_excluded, states_excluded,
  contact_name, contact_email, contact_phone, submission_email, cc_emails, notes
)
select
  'Mint Funding', 'direct', true, false,
  10000, 3000000,
  30000, 6,
  4, 35,
  '{}'::text[], '{}'::text[],
  'Ezra S.', 'ezra@mintfunding.com', '845-662-9377', 'deals@mintfunding.com', array['ezra@mintfunding.com'],
  'Guidelines from Mint''s ISO sheet (Nov 2026), sent by Ezra 2026-12-16. Revenue is net of transfers and advances: $30k+ a month, trucking and construction $35k+, auto sales $100k+ (only the $30k floor is checked here). 4+ deposits a month with room for 5 low days. No FICO minimum. 1st position and up, under 35% leverage. Up to 220 days (44 weeks), daily, weekly or bi-weekly. Satisfied defaults case by case. Case-by-case industries (not blocked): financial services, cannabis, law firms, real estate, staffing, solar, non-profit. Send: one-page signed application, the four most recent months of bank statements, a position rundown with payoff support. Buy rate 1.34 standard (1.32 or 1.30 case by case); up to 15 points; commission paid Mondays. Renewals at 50% paid in. Ezra''s other number on the sheet: 347-353-9993.'
where not exists (select 1 from public.funders where name ilike '%mint%');

insert into public.funders (
  name, type, active, auto_send,
  min_amount, max_amount,
  min_monthly_deposits, min_months_in_business,
  max_negative_days,
  industries_excluded, states_excluded,
  contact_name, contact_email, contact_phone, submission_email, cc_emails, notes
)
select
  'Cityview Funding', 'direct', true, false,
  10000, 500000,
  40000, 12,
  5,
  array['auto sales', 'car dealer', 'dealership', 'crypto'],
  array['TX'],
  'Jacob', 'jacob@cityviewfunding.com', '347-940-1174', 'subs@cityviewfunding.com', array['jacob@cityviewfunding.com'],
  'Guidelines from Jacob''s email and Cityview''s submission sheet, 2026-12-16. $40k+ monthly revenue; trucking, staffing and construction are restricted and need $100k+ (only the $40k floor is checked here). Cash businesses are prohibited too (not checked here). Texas is restricted for now. 1 year in business. 1st position and up, sweet spot 2nd to 8th. Up to 36 weeks, daily or weekly. Max 5 NSF or negative days in the most recent statement. Send: signed application and 3 months of business bank statements; balances, contracts or comp offers up front speed it up. Stips to fund: driver''s licence, voided check, A/R report (or CC statements), proof of ownership, merchant contact info, manual bank login, funding call. Common declines: mostly cash, Zelle or factored deposits, heavy overdrafts, heavy stacking, poor MCA history, poor month-to-date. Points: 1.499 = 12, 1.459 = 10, 1.399 = 7, 1.349 = 3. Closing fees about 5 to 10%. Office 718-540-7173.'
where not exists (select 1 from public.funders where name ilike '%cityview%' or name ilike '%city view%');

insert into public.funders (
  name, type, active, auto_send,
  contact_name, contact_email, contact_phone, submission_email, notes
)
select
  'River Advance', 'direct', false, false,
  'ISO Department (Nathan)', 'iso@riveradvance.com', '718-288-8644', null,
  'Stevie''s emails 2026-12-16 and 2026-12-17: no portal or online application; ISO paperwork received 2026-12-17 and being completed. Inactive until the paperwork is done and their guidelines and submission address are in.'
where not exists (select 1 from public.funders where name ilike '%river advance%');
