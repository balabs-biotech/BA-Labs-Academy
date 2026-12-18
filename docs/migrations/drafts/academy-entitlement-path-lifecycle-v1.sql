-- DRAFT ONLY — apply only after the entitlement-content-protection draft
-- has been validated in an isolated PostgreSQL database.
-- This patch aligns learner enrollment, progress recording and certificate
-- issuance with the entitlement model. It is not in supabase/migrations/.

begin;

-- Keep SELECT ownership policy intact. Replace only the public-only write
-- policies so an entitled learner can enroll in a published restricted path.
drop policy if exists "Members can enroll in public paths"
  on public.academy_path_enrollments;
create policy "Members can enroll in public or entitled paths"
on public.academy_path_enrollments
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.academy_learning_paths p
    where p.id = academy_path_enrollments.path_id
      and p.status = 'PUBLISHED'
      and p.published_at is not null
      and (p.visibility = 'PUBLIC'
           or private.academy_user_has_path_access(p.id))
  )
);

-- Enrollment lifecycle state is server-managed. Learners may read and enroll,
-- but cannot directly alter status/timestamps. The certificate RPC below is
-- SECURITY DEFINER and performs the validated transition itself.
drop policy if exists "Members can update their own path enrollments"
  on public.academy_path_enrollments;
-- PostgreSQL truncates policy identifiers to 63 bytes; remove the prior
-- overlength policy name as stored by the database as well.
drop policy if exists "Members can update their own public or entitled path enrollment"
  on public.academy_path_enrollments;
revoke update on table public.academy_path_enrollments from authenticated;

-- No direct INSERT/UPDATE grant is added to path_item_progress. Learner writes
-- continue through this authenticated-only SECURITY DEFINER RPC.
create or replace function public.academy_record_path_item_progress(
  p_path_item_id uuid,
  p_completed boolean default false
)
returns public.academy_path_item_progress
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_path_id uuid;
  v_content_id uuid;
  v_record public.academy_path_item_progress;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select pi.path_id, pi.content_id
    into v_path_id, v_content_id
  from public.academy_learning_path_items pi
  join public.academy_learning_paths p
    on p.id = pi.path_id
   and p.status = 'PUBLISHED'
   and p.published_at is not null
   and (p.visibility = 'PUBLIC'
        or private.academy_user_has_path_access(p.id))
  join public.content_items c
    on c.id = pi.content_id
   and c.status = 'PUBLISHED'
   and c.editorial_status = 'PUBLISHED'
   and c.published_at is not null
   and (c.visibility = 'PUBLIC'
        or private.academy_user_has_content_access(c.id))
  join public.academy_path_enrollments e
    on e.path_id = pi.path_id
   and e.user_id = v_uid
   and e.enrollment_status = 'ACTIVE'
  where pi.id = p_path_item_id;

  if v_path_id is null or v_content_id is null then
    raise exception 'Active enrollment and published, authorized path item are required'
      using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.academy_path_item_prerequisites prereq
    where prereq.path_id = v_path_id
      and prereq.item_id = p_path_item_id
      and not exists (
        select 1 from public.academy_path_item_progress completed
        where completed.user_id = v_uid
          and completed.path_item_id = prereq.prerequisite_item_id
          and completed.progress_status = 'COMPLETED'
      )
  ) then
    raise exception 'Path item prerequisites are not completed'
      using errcode = '23514';
  end if;

  insert into public.academy_path_item_progress (
    user_id, path_item_id, progress_status, progress_percent,
    started_at, completed_at, last_accessed_at, updated_at
  )
  values (
    v_uid, p_path_item_id,
    case when coalesce(p_completed, false) then 'COMPLETED' else 'IN_PROGRESS' end,
    case when coalesce(p_completed, false) then 100 else 10 end,
    now(),
    case when coalesce(p_completed, false) then now() else null end,
    now(), now()
  )
  on conflict (user_id, path_item_id) do update
  set progress_status = case
        when public.academy_path_item_progress.progress_status = 'COMPLETED'
          then 'COMPLETED'
        when excluded.progress_status = 'COMPLETED' then 'COMPLETED'
        else 'IN_PROGRESS'
      end,
      progress_percent = greatest(
        public.academy_path_item_progress.progress_percent,
        excluded.progress_percent
      ),
      started_at = coalesce(public.academy_path_item_progress.started_at, now()),
      completed_at = coalesce(
        public.academy_path_item_progress.completed_at, excluded.completed_at
      ),
      last_accessed_at = now(),
      updated_at = now()
  returning * into v_record;

  return v_record;
end;
$function$;

revoke all on function public.academy_record_path_item_progress(uuid, boolean)
  from public, anon;
grant execute on function public.academy_record_path_item_progress(uuid, boolean)
  to authenticated;

-- Certificate issuance now checks the same current entitlement as path access.
-- A revoked certificate is never silently reactivated by a retry.
create or replace function public.academy_issue_path_certificate(p_path_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_path public.academy_learning_paths%rowtype;
  v_missing integer;
  v_missing_assessments integer;
  v_unauthorized_content integer;
  v_unauthorized_assessments integer;
  v_existing text;
  v_revoked_at timestamptz;
  v_code text;
  v_snapshot jsonb;
  v_certificate_id uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_path
  from public.academy_learning_paths p
  where p.id = p_path_id
    and p.status = 'PUBLISHED'
    and p.published_at is not null
    and (p.visibility = 'PUBLIC'
         or private.academy_user_has_path_access(p.id));

  if not found then
    raise exception 'Published and authorized pathway not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.academy_path_enrollments e
    where e.user_id = v_user and e.path_id = p_path_id
      and e.enrollment_status in ('ACTIVE', 'COMPLETED')
  ) then
    raise exception 'Active pathway enrollment required' using errcode = '42501';
  end if;

  select count(*) into v_missing
  from public.academy_learning_path_items i
  where i.path_id = p_path_id and i.is_required
    and not exists (
      select 1 from public.academy_path_item_progress p
      where p.user_id = v_user and p.path_item_id = i.id
        and p.progress_status = 'COMPLETED'
    );

  if v_missing > 0 then
    raise exception 'Required learning steps remain incomplete' using errcode = '23514';
  end if;

  -- Revalidate current access to every required resource at certificate time.
  -- Historical progress alone must not bypass a later entitlement revocation.
  select count(*) into v_unauthorized_content
  from public.academy_learning_path_items i
  left join public.content_items c on c.id = i.content_id
  where i.path_id = p_path_id
    and i.is_required
    and (
      c.id is null
      or c.status <> 'PUBLISHED'
      or c.editorial_status <> 'PUBLISHED'
      or c.published_at is null
      or not (
        c.visibility = 'PUBLIC'
        or private.academy_user_has_content_access(c.id)
      )
    );

  if v_unauthorized_content > 0 then
    raise exception 'Current access to one or more required learning resources is missing'
      using errcode = '42501';
  end if;

  select count(*) into v_unauthorized_assessments
  from public.academy_path_assessments pa
  left join public.academy_assessments a on a.id = pa.assessment_id
  where pa.path_id = p_path_id
    and pa.is_required
    and (
      a.id is null
      or a.status <> 'PUBLISHED'
      or a.published_at is null
      or not (
        a.visibility = 'PUBLIC'
        or private.academy_user_has_assessment_access(a.id)
      )
    );

  if v_unauthorized_assessments > 0 then
    raise exception 'Current access to one or more required assessments is missing'
      using errcode = '42501';
  end if;

  select count(*) into v_missing_assessments
  from public.academy_path_assessments pa
  where pa.path_id = p_path_id and pa.is_required
    and not exists (
      select 1 from public.academy_assessment_attempts a
      where a.user_id = v_user and a.assessment_id = pa.assessment_id
        and a.assessment_version = (
          select current_assessment.version_label
          from public.academy_assessments current_assessment
          where current_assessment.id = pa.assessment_id
        )
        and a.status = 'SUBMITTED' and a.passed and a.score >= pa.minimum_score
    );

  if v_missing_assessments > 0 then
    raise exception 'Required assessment results are missing or below threshold'
      using errcode = '23514';
  end if;

  select certificate_code, revoked_at
    into v_existing, v_revoked_at
  from public.academy_certificates
  where user_id = v_user and path_id = p_path_id
    and path_version = v_path.version_label;

  if found then
    if v_revoked_at is not null then
      raise exception 'A revoked certificate for this pathway version requires administrative review'
        using errcode = '42501';
    end if;
    return v_existing;
  end if;

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
  v_snapshot := jsonb_build_object(
    'path_code', v_path.code,
    'path_title', v_path.title,
    'path_version', v_path.version_label,
    'required_steps', (
      select count(*) from public.academy_learning_path_items
      where path_id = p_path_id and is_required
    ),
    'assessment_results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'assessment_id', pa.assessment_id,
        'minimum_score', pa.minimum_score,
        'best_score', (
          select max(a.score) from public.academy_assessment_attempts a
          where a.user_id = v_user and a.assessment_id = pa.assessment_id
            and a.assessment_version = (
              select current_assessment.version_label
              from public.academy_assessments current_assessment
              where current_assessment.id = pa.assessment_id
            )
            and a.status = 'SUBMITTED'
        )
      ))
      from public.academy_path_assessments pa
      where pa.path_id = p_path_id and pa.is_required
    ), '[]'::jsonb)
  );

  insert into public.academy_certificates (
    certificate_code, user_id, path_id, path_version,
    certificate_title, result_snapshot
  )
  values (
    v_code, v_user, p_path_id, v_path.version_label,
    v_path.title, v_snapshot
  )
  on conflict (user_id, path_id, path_version) do nothing
  returning id, certificate_code into v_certificate_id, v_code;

  if v_certificate_id is null then
    select certificate_code into v_code
    from public.academy_certificates
    where user_id = v_user and path_id = p_path_id
      and path_version = v_path.version_label and revoked_at is null;

    if v_code is null then
      raise exception 'Certificate issuance conflicted with an existing record'
        using errcode = '23505';
    end if;
    return v_code;
  end if;

  update public.academy_path_enrollments
  set enrollment_status = 'COMPLETED',
      completed_at = coalesce(completed_at, now()),
      updated_at = now()
  where user_id = v_user and path_id = p_path_id;

  insert into public.academy_editorial_events (
    actor_user_id, entity_type, entity_id, entity_key,
    action, new_data, note
  )
  values (
    v_user, 'CERTIFICATE', v_certificate_id, v_code,
    'CERTIFICATE_ISSUED', v_snapshot,
    'Certificate issued after server-side pathway and entitlement validation'
  );

  return v_code;
end;
$function$;

revoke all on function public.academy_issue_path_certificate(uuid)
  from public, anon;
grant execute on function public.academy_issue_path_certificate(uuid)
  to authenticated;

-- Isolated-database tests must prove:
-- * PUBLIC paths still enroll/record/issue as before.
-- * A learner with the exact active path/program entitlement can enroll,
--   record progress and issue a certificate.
-- * No entitlement, suspended/revoked entitlement, or an out-of-scope path
--   cannot enroll, record new progress or issue a new certificate.
-- * Content entitlement is also checked for every path item.
-- * Prerequisites and owner isolation remain intact.
-- * A previously revoked certificate is not silently reactivated.
-- * An already-issued certificate follows the separately defined revocation
--   policy; entitlement revocation alone does not rewrite historical records.

commit;
