-- Assessment catalogue/editorial reads do not need the author account UUID.
-- Keep the existing RLS policies, but replace table-wide SELECT with explicit columns.

revoke select on table public.academy_assessments from public, anon, authenticated;

grant select (
  id, code, title, description, pass_score, max_attempts,
  time_limit_minutes, version_label, published_at
) on public.academy_assessments to anon;

grant select (
  id, code, title, description, pass_score, max_attempts,
  time_limit_minutes, version_label, status, visibility,
  published_at, updated_at
) on public.academy_assessments to authenticated;
