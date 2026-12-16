-- Academy assessment, certificate and competency privilege hardening
-- DRAFT ONLY: not an active Supabase migration. Requires migration-history
-- reconciliation and isolated PostgreSQL verification before production use.
begin;

-- Public assessment catalogue remains readable through existing SELECT RLS.
-- Writes are performed by approved SECURITY DEFINER RPCs, not direct table DML.
revoke all privileges on table
  public.academy_assessments,
  public.academy_assessment_questions,
  public.academy_assessment_options,
  public.academy_path_assessments
from anon, authenticated;
grant select on table
  public.academy_assessments,
  public.academy_assessment_questions,
  public.academy_assessment_options,
  public.academy_path_assessments
to anon, authenticated;

-- Attempt and response data are learner-private. Anonymous has no access;
-- authenticated gets SELECT only, constrained by existing/replacement RLS.
revoke all privileges on table
  public.academy_assessment_attempts,
  public.academy_assessment_responses
from anon, authenticated;
grant select on table
  public.academy_assessment_attempts,
  public.academy_assessment_responses
to authenticated;

-- Certificates are private to the authenticated owner. Public verification
-- remains through academy_verify_certificate(code), not direct table reads.
revoke all privileges on table public.academy_certificates from anon, authenticated;
grant select on table public.academy_certificates to authenticated;

-- Evidence is append-only through server-side assessment submission.
revoke all privileges on table public.academy_competency_evidence from anon, authenticated;
grant select on table public.academy_competency_evidence to authenticated;

-- Mastery is a security-invoker VIEW over evidence. No anonymous access;
-- authenticated SELECT is filtered by the underlying evidence RLS.
revoke all privileges on table public.academy_learner_competency_mastery from anon, authenticated;
grant select on table public.academy_learner_competency_mastery to authenticated;

-- Path item progress is written by the record-progress RPC; client reads
-- remain scoped to the owner by its SELECT policy.
revoke all privileges on table public.academy_path_item_progress from anon, authenticated;
grant select on table public.academy_path_item_progress to authenticated;

-- Verify effective client privileges. RLS remains independently required.
do $$
declare
  v_name text;
  v_anon_select boolean;
  v_auth_select boolean;
begin
  foreach v_name in array array[
    'academy_assessments','academy_assessment_questions',
    'academy_assessment_options','academy_path_assessments',
    'academy_assessment_attempts','academy_assessment_responses',
    'academy_certificates','academy_competency_evidence',
    'academy_learner_competency_mastery','academy_path_item_progress'
  ] loop
    v_anon_select := has_table_privilege('anon', format('public.%I',v_name), 'SELECT');
    v_auth_select := has_table_privilege('authenticated', format('public.%I',v_name), 'SELECT');

    if v_name in ('academy_assessments','academy_assessment_questions',
                  'academy_assessment_options','academy_path_assessments') then
      if not v_anon_select or not v_auth_select then
        raise exception 'Expected public SELECT grants missing on public.%',v_name;
      end if;
    elsif v_name = 'academy_assessment_attempts'
       or v_name = 'academy_assessment_responses'
       or v_name = 'academy_certificates'
       or v_name = 'academy_competency_evidence'
       or v_name = 'academy_learner_competency_mastery'
       or v_name = 'academy_path_item_progress' then
      if v_anon_select or not v_auth_select then
        raise exception 'Unexpected anon/authenticated SELECT grants on public.%',v_name;
      end if;
    end if;

    if has_table_privilege('anon',format('public.%I',v_name),'INSERT')
       or has_table_privilege('anon',format('public.%I',v_name),'UPDATE')
       or has_table_privilege('anon',format('public.%I',v_name),'DELETE')
       or has_table_privilege('anon',format('public.%I',v_name),'TRUNCATE')
       or has_table_privilege('authenticated',format('public.%I',v_name),'INSERT')
       or has_table_privilege('authenticated',format('public.%I',v_name),'UPDATE')
       or has_table_privilege('authenticated',format('public.%I',v_name),'DELETE')
       or has_table_privilege('authenticated',format('public.%I',v_name),'TRUNCATE')
       or has_table_privilege('anon',format('public.%I',v_name),'REFERENCES')
       or has_table_privilege('authenticated',format('public.%I',v_name),'REFERENCES')
       or has_table_privilege('anon',format('public.%I',v_name),'TRIGGER')
       or has_table_privilege('authenticated',format('public.%I',v_name),'TRIGGER')
       or has_table_privilege('anon',format('public.%I',v_name),'MAINTAIN')
       or has_table_privilege('authenticated',format('public.%I',v_name),'MAINTAIN') then
      raise exception 'Unexpected direct DML/TRUNCATE privilege remains on public.%',v_name;
    end if;
  end loop;
end;
$$;

commit;
