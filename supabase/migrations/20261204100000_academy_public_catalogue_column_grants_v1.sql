-- Public training catalogue: expose only fields intended for anonymous visitors.
-- Table-level SELECT grants would otherwise let PostgREST clients request every
-- column, even when the frontend currently projects a smaller subset.

revoke select on table
  public.academy_training_offerings,
  public.academy_training_sessions
from public, anon, authenticated;

-- Anonymous catalogue projection. status is retained for the RLS/filter predicate.
grant select (
  id, offering_code, title, description, specialty_code,
  audience_profile, delivery_regime, default_duration_days, status
) on public.academy_training_offerings to anon;

grant select (
  id, offering_id, session_code, starts_at, ends_at,
  delivery_mode, registration_opens_at, registration_closes_at, status
) on public.academy_training_sessions to anon;

-- Authenticated editorial users need the operational fields used by the
-- Academy console; RLS still limits row visibility to active editorial members.
grant select (
  id, offering_code, title, description, specialty_code,
  audience_profile, delivery_regime, partner_id, agreement_id,
  default_duration_days, default_capacity, status, created_at
) on public.academy_training_offerings to authenticated;

grant select (
  id, offering_id, session_code, starts_at, ends_at, venue_code,
  delivery_mode, capacity, status, registration_opens_at,
  registration_closes_at, created_at
) on public.academy_training_sessions to authenticated;
