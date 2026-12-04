-- Academy least-privilege training operations and assessment answer keys.
-- Reversible: restore the previous broad policy from migration
-- 20261122014000_academy_training_operations_schema_v1.sql if rollback is required.

create or replace function public.academy_is_assessment_author()
returns boolean
language sql
stable
security definer
set search_path=''
as $function$
  select exists (
    select 1
    from public.academy_memberships m
    where m.user_id = auth.uid()
      and m.membership_status = 'ACTIVE'
      and m.role in ('OWNER','ADMIN','EDITOR')
  );
$function$;

revoke all on function public.academy_is_assessment_author() from public, anon;
grant execute on function public.academy_is_assessment_author() to authenticated;

drop policy if exists "Editorial members can read assessment answer keys"
  on public.academy_assessment_answer_keys;
create policy "Assessment authors can read answer keys"
  on public.academy_assessment_answer_keys
  for select to authenticated
  using (public.academy_is_assessment_author());

-- Remove the original blanket SELECT policy from every training operations table.
do $$
declare t text;
begin
  foreach t in array array[
    'academy_training_partners',
    'academy_training_agreements',
    'academy_training_offerings',
    'academy_training_sessions',
    'academy_training_enrollments',
    'academy_training_attendance',
    'academy_training_documents',
    'academy_training_billing_records'
  ] loop
    execute format(
      'drop policy if exists "Academy editorial members can read training operations" on public.%I',
      t
    );
  end loop;
end $$;

-- Reference/legal and financial records: OWNER/ADMIN only.
create policy "Academy owners and admins can read training partners"
  on public.academy_training_partners
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create policy "Academy owners and admins can read training agreements"
  on public.academy_training_agreements
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create policy "Academy owners and admins can read training billing"
  on public.academy_training_billing_records
  for select to authenticated
  using (public.academy_is_owner_or_admin());

-- Public catalogue rules remain separate; editorial roles may also inspect
-- the full offer/session records needed to prepare the programme calendar.
create policy "Academy editorial members can read training offerings"
  on public.academy_training_offerings
  for select to authenticated
  using (public.academy_is_editorial_member());

create policy "Academy editorial members can read training sessions"
  on public.academy_training_sessions
  for select to authenticated
  using (public.academy_is_editorial_member());

-- Enrollment, attendance and document tables are not directly readable by
-- editors/reviewers. Existing learner-own policies are intentionally retained.
create policy "Academy owners and admins can read training enrollments"
  on public.academy_training_enrollments
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create policy "Academy owners and admins can read training attendance"
  on public.academy_training_attendance
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create policy "Academy owners and admins can read training documents"
  on public.academy_training_documents
  for select to authenticated
  using (public.academy_is_owner_or_admin());

-- A narrow attendance workspace for EDITORs: participant name/category/status
-- and attendance facts only. No email, contract, invoice, note or document data.
create or replace function public.academy_get_training_attendance_workspace()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_role text;
  v_result jsonb;
begin
  select m.role into v_role
  from public.academy_memberships m
  where m.user_id = auth.uid()
    and m.membership_status = 'ACTIVE';

  if v_role is null or v_role not in ('OWNER','ADMIN','EDITOR') then
    raise exception 'Training operations access denied' using errcode = '42501';
  end if;

  if v_role in ('OWNER','ADMIN') then
    select jsonb_build_object(
      'enrollments', coalesce((
        select jsonb_agg(to_jsonb(e))
        from public.academy_training_enrollments e
      ), '[]'::jsonb),
      'attendance', coalesce((
        select jsonb_agg(to_jsonb(a))
        from public.academy_training_attendance a
      ), '[]'::jsonb)
    ) into v_result;
  else
    select jsonb_build_object(
      'enrollments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', e.id,
          'session_id', e.session_id,
          'participant_name', e.participant_name,
          'participant_category', e.participant_category,
          'enrollment_status', e.enrollment_status,
          'enrolled_at', e.enrolled_at
        ))
        from public.academy_training_enrollments e
      ), '[]'::jsonb),
      'attendance', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', a.id,
          'enrollment_id', a.enrollment_id,
          'training_date', a.training_date,
          'attendance_status', a.attendance_status,
          'attended_minutes', a.attended_minutes,
          'recorded_at', a.recorded_at
        ))
        from public.academy_training_attendance a
      ), '[]'::jsonb)
    ) into v_result;
  end if;

  return coalesce(v_result, '{}'::jsonb);
end;
$function$;

revoke all on function public.academy_get_training_attendance_workspace() from public, anon;
grant execute on function public.academy_get_training_attendance_workspace() to authenticated;
