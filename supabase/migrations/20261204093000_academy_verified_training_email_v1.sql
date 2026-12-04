-- Require a confirmed account email for public training registration.
-- The email is derived from auth.users; the browser no longer supplies it.

drop function if exists public.academy_enroll_training_session(uuid,text,text,text);

create function public.academy_enroll_training_session(
  p_session_id uuid,
  p_participant_name text,
  p_participant_category text default 'OTHER'
)
returns uuid
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_session public.academy_training_sessions%rowtype;
  v_count integer;
  v_id uuid;
  v_auth_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  select lower(u.email) into v_auth_email
  from auth.users u
  where u.id=auth.uid()
    and u.email_confirmed_at is not null;

  if v_auth_email is null then
    raise exception 'A verified account email is required' using errcode='42501';
  end if;

  if p_session_id is null or nullif(btrim(p_participant_name),'') is null then
    raise exception 'Session and participant name are required' using errcode='22023';
  end if;

  if p_participant_category is null
     or p_participant_category not in ('STUDENT','EMPLOYEE','SELF_EMPLOYED','JOB_SEEKER','OTHER') then
    raise exception 'Invalid participant category' using errcode='22023';
  end if;

  select * into v_session
  from public.academy_training_sessions
  where id=p_session_id
  for update;

  if not found or v_session.status<>'OPEN' then
    raise exception 'Session is not open for registration' using errcode='23514';
  end if;

  -- SECURITY DEFINER bypasses catalogue RLS: independently verify the
  -- parent offering and, where applicable, its partner/agreement chain.
  -- Shared row locks serialize enrollment against concurrent suspension,
  -- expiry-state changes, or offering deactivation.
  perform 1
  from public.academy_training_offerings o
  where o.id=v_session.offering_id
    and o.status='ACTIVE'
    and o.delivery_regime='PRIVATE_WORKSHOP'
  for share;

  if not found then
    perform 1
    from public.academy_training_offerings o
    join public.academy_training_partners p on p.id=o.partner_id
    join public.academy_training_agreements a on a.id=o.agreement_id
    where o.id=v_session.offering_id
      and o.status='ACTIVE'
      and o.delivery_regime in ('PARTNER_DELIVERED','APPROVED_ESTABLISHMENT')
      and p.status='ACTIVE'
      and p.approval_number is not null
      and (p.approval_valid_from is null or p.approval_valid_from<=current_date)
      and (p.approval_valid_until is null or p.approval_valid_until>=current_date)
      and a.status='ACTIVE'
      and (a.valid_from is null or a.valid_from<=current_date)
      and (a.valid_until is null or a.valid_until>=current_date)
    for share of o,p,a;

    if not found then
      raise exception 'Training offering, partner approval or agreement is not active and valid' using errcode='23514';
    end if;
  end if;

  if v_session.registration_opens_at is not null and now()<v_session.registration_opens_at then
    raise exception 'Registration has not opened' using errcode='23514';
  end if;

  if v_session.registration_closes_at is not null and now()>v_session.registration_closes_at then
    raise exception 'Registration is closed' using errcode='23514';
  end if;

  if exists(
    select 1 from public.academy_training_enrollments
    where session_id=p_session_id
      and lower(participant_email)=v_auth_email
      and enrollment_status not in ('CANCELLED')
  ) then
    raise exception 'Participant already registered' using errcode='23505';
  end if;

  select count(*) into v_count
  from public.academy_training_enrollments
  where session_id=p_session_id
    and enrollment_status in ('PENDING','CONFIRMED','COMPLETED');

  if v_count>=v_session.capacity then
    insert into public.academy_training_enrollments(
      session_id,user_id,participant_name,participant_email,participant_category,enrollment_status
    )
    values(
      p_session_id,auth.uid(),btrim(p_participant_name),v_auth_email,p_participant_category,'WAITLISTED'
    )
    returning id into v_id;
  else
    insert into public.academy_training_enrollments(
      session_id,user_id,participant_name,participant_email,participant_category,enrollment_status
    )
    values(
      p_session_id,auth.uid(),btrim(p_participant_name),v_auth_email,p_participant_category,'PENDING'
    )
    returning id into v_id;
  end if;

  return v_id;
end;
$function$;

revoke all on function public.academy_enroll_training_session(uuid,text,text) from public,anon;
grant execute on function public.academy_enroll_training_session(uuid,text,text) to authenticated;
