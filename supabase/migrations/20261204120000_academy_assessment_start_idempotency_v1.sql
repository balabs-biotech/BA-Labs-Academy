-- Make assessment start idempotent while an attempt is still valid.
-- Repeated clicks/retries resume the active attempt instead of consuming the attempt quota.
create or replace function public.academy_start_assessment(p_assessment_id uuid) returns uuid
language plpgsql
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_assessment public.academy_assessments%rowtype;
 v_count integer;
 v_attempt_id uuid;
 v_active_started_at timestamptz;
begin
 if v_user is null then
  raise exception 'Authentication required' using errcode='42501';
 end if;

 -- Serialize starts for this assessment before looking for active attempts
 -- and counting the learner's attempts.
 select * into v_assessment
 from public.academy_assessments
 where id=p_assessment_id
  and status='PUBLISHED'
  and visibility='PUBLIC'
 for update;

 if not found then
  raise exception 'Published assessment not found' using errcode='P0002';
 end if;

 select id,started_at
 into v_attempt_id,v_active_started_at
 from public.academy_assessment_attempts
 where assessment_id=p_assessment_id
  and user_id=v_user
  and status='IN_PROGRESS'
 order by started_at desc
 limit 1
 for update;

 if found then
  if v_assessment.time_limit_minutes is null
   or now()<=v_active_started_at+make_interval(mins=>v_assessment.time_limit_minutes) then
   return v_attempt_id;
  end if;

  update public.academy_assessment_attempts
  set status='EXPIRED',submitted_at=now()
  where id=v_attempt_id and status='IN_PROGRESS';
 end if;

 select count(*) into v_count
 from public.academy_assessment_attempts
 where assessment_id=p_assessment_id and user_id=v_user;

 if v_assessment.max_attempts is not null and v_count>=v_assessment.max_attempts then
  -- Return NULL instead of raising: an exception would roll back the EXPIRED update above.
  return null;
 end if;

 insert into public.academy_assessment_attempts(
  assessment_id,user_id,attempt_number,assessment_version
 )
 values(
  p_assessment_id,v_user,v_count+1,v_assessment.version_label
 )
 returning id into v_attempt_id;

 return v_attempt_id;
end;$function$;

revoke all on function public.academy_start_assessment(uuid) from public,anon;
grant execute on function public.academy_start_assessment(uuid) to authenticated;
