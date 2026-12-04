-- What's new: every application sent from a lead's page opens the one-page form (2026-12-04).
-- Only a notification; no schema change. Run once: running it again sends it again.

select public.announce(
  'Applications from a lead''s page now open the one-page form',
  'Every email you send from a lead''s page (The application, Thanks for your time, Not right now, Wants options first, Has an offer) and every link you copy there now opens the one-page Working Capital Application, filled in with what you know about the lead and signed at the bottom. The emails say the same as before. Links sent before today still open the step-by-step form.',
  null,
  'all');
