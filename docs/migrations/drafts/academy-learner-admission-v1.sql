-- DRAFT ONLY — NOT AN ACTIVE SUPABASE MIGRATION.
-- Review required before moving this file into supabase/migrations/.
-- This draft creates a learner entitlement boundary separate from editorial roles.
-- Codes are HMAC-SHA256 digests; plaintext codes must exist only in the issuing Edge Function response.

begin;

create table public.academy_access_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 160),
  email_normalized text not null check (email_normalized = lower(btrim(email_normalized))),
  requested_scope text not null,
  approved_scope jsonb,
  motivation text check (motivation is null or char_length(motivation) <= 2000),
  status text not null default 'SUBMITTED'
    check (status in ('SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN','ENROLLED')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  retention_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index academy_access_applications_one_open_per_email
  on public.academy_access_applications(email_normalized)
  where status in ('SUBMITTED','UNDER_REVIEW','APPROVED');

create table public.academy_access_codes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.academy_access_applications(id) on delete cascade,
  email_normalized text not null check (email_normalized = lower(btrim(email_normalized))),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'ISSUED'
    check (status in ('ISSUED','REDEEMED','EXPIRED','REVOKED')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  check (expires_at > issued_at),
  check ((status = 'REDEEMED') = (redeemed_at is not null)),
  check ((status = 'REDEEMED') = (redeemed_by is not null)),
  check ((status = 'REVOKED') = (revoked_at is not null))
);

create unique index academy_access_codes_one_issued_per_application
  on public.academy_access_codes(application_id)
  where status = 'ISSUED';

create table public.academy_learner_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  application_id uuid not null unique references public.academy_access_applications(id),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','REVOKED')),
  access_scope jsonb not null,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.academy_access_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.academy_access_applications(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'APPLICATION_SUBMITTED','APPLICATION_REVIEWED','APPLICATION_APPROVED',
    'APPLICATION_REJECTED','CODE_ISSUED','CODE_REVOKED','CODE_REDEEMED',
    'ENTITLEMENT_SUSPENDED','ENTITLEMENT_REACTIVATED','ENTITLEMENT_REVOKED'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.academy_access_applications enable row level security;
alter table public.academy_access_codes enable row level security;
alter table public.academy_learner_entitlements enable row level security;
alter table public.academy_access_events enable row level security;

revoke all on table public.academy_access_applications,
  public.academy_access_codes,
  public.academy_learner_entitlements,
  public.academy_access_events
from public, anon, authenticated;

grant select on table public.academy_access_applications,
  public.academy_learner_entitlements,
  public.academy_access_events
to authenticated;

grant all on table public.academy_access_applications,
  public.academy_access_codes,
  public.academy_learner_entitlements,
  public.academy_access_events
to service_role;

create policy "Academy admins can read access applications"
  on public.academy_access_applications
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create policy "Learners can read their own entitlement"
  on public.academy_learner_entitlements
  for select to authenticated
  using (user_id = (select auth.uid()) or public.academy_is_owner_or_admin());

create policy "Academy admins can read access audit events"
  on public.academy_access_events
  for select to authenticated
  using (public.academy_is_owner_or_admin());

create or replace function public.academy_redeem_access_code(p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_application_id uuid;
  v_application_email text;
  v_approved_scope jsonb;
  v_existing_application_id uuid;
  v_existing_entitlement_status text;
  v_code_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid access code' using errcode = '22023';
  end if;

  select lower(u.email), u.email_confirmed_at
    into v_email, v_email_confirmed_at
  from auth.users u
  where u.id = v_user_id;

  if v_email is null or v_email_confirmed_at is null then
    raise exception 'A confirmed email address is required' using errcode = '42501';
  end if;

  select e.application_id, e.status
    into v_existing_application_id, v_existing_entitlement_status
  from public.academy_learner_entitlements e
  where e.user_id = v_user_id;

  if v_existing_application_id is not null then
    if exists (
      select 1 from public.academy_access_codes c
      where c.application_id = v_existing_application_id
        and c.code_hash = p_code_hash
        and c.status = 'REDEEMED'
        and c.redeemed_by = v_user_id
    ) then
      return jsonb_build_object('status', v_existing_entitlement_status);
    end if;
    raise exception 'An entitlement already exists for this account' using errcode = '23505';
  end if;

  select c.id, c.application_id, c.email_normalized, a.approved_scope
    into v_code_id, v_application_id, v_application_email, v_approved_scope
  from public.academy_access_codes c
  join public.academy_access_applications a on a.id = c.application_id
  where c.code_hash = p_code_hash
    and c.status = 'ISSUED'
    and c.expires_at > now()
    and a.status = 'APPROVED'
  for update of c;

  if v_code_id is null or v_application_email <> v_email then
    raise exception 'Invalid or unavailable access code' using errcode = '22023';
  end if;

  update public.academy_access_codes
  set status = 'REDEEMED', redeemed_at = now(), redeemed_by = v_user_id
  where id = v_code_id and status = 'ISSUED';

  if not found then
    raise exception 'Invalid or unavailable access code' using errcode = '22023';
  end if;

  insert into public.academy_learner_entitlements(
    user_id, application_id, status, access_scope
  ) values (
    v_user_id, v_application_id, 'ACTIVE', v_approved_scope
  );

  update public.academy_access_applications
  set status = 'ENROLLED', updated_at = now()
  where id = v_application_id and status = 'APPROVED';

  insert into public.academy_access_events(application_id, actor_user_id, event_type)
  values (v_application_id, v_user_id, 'CODE_REDEEMED');

  return jsonb_build_object('status', 'ACTIVE');
end;
$function$;

revoke all on function public.academy_redeem_access_code(text) from public, anon;
grant execute on function public.academy_redeem_access_code(text) to authenticated;




-- Persistent fixed-window limiter. Only a keyed digest of the ingress IP is retained.
create table public.academy_access_submission_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}(
  p_full_name text,
  p_email_normalized text,
  p_requested_scope text,
  p_motivation text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_application_id uuid;
begin
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 160
    or p_email_normalized is null
    or p_email_normalized <> lower(btrim(p_email_normalized))
    or char_length(p_email_normalized) > 254
    or p_requested_scope is null or char_length(btrim(p_requested_scope)) not between 1 and 120
    or (p_motivation is not null and char_length(p_motivation) > 2000) then
    raise exception 'Invalid application details' using errcode = '22023';
  end if;

  insert into public.academy_access_applications(
    full_name,email_normalized,requested_scope,motivation
  ) values (
    btrim(p_full_name),p_email_normalized,btrim(p_requested_scope),nullif(btrim(coalesce(p_motivation,'')),'')
  )
  returning id into v_application_id;

  insert into public.academy_access_events(application_id,event_type)
  values (v_application_id,'APPLICATION_SUBMITTED');

  return jsonb_build_object('accepted',true);
exception
  when unique_violation then
    -- Same public response for duplicate pending/approved addresses; do not reveal account/application existence.
    return jsonb_build_object('accepted',true);
end;
$function$;

revoke all on function public.academy_submit_access_application(text,text,text,text) from public, anon, authenticated;
grant execute on function public.academy_submit_access_application(text,text,text,text) to service_role;

create or replace function public.academy_review_access_application(
  p_application_id uuid,
  p_new_status text,
  p_decision_note text default null,
  p_approved_scope jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN') then
    raise exception 'Invalid application status' using errcode = '22023';
  end if;
  if p_new_status = 'APPROVED' and (p_approved_scope is null or jsonb_typeof(p_approved_scope) not in ('array','object')) then
    raise exception 'Approved access scope is required' using errcode = '22023';
  end if;
  if p_decision_note is not null and char_length(p_decision_note) > 1000 then
    raise exception 'Decision note is too long' using errcode = '22023';
  end if;

  select a.status into v_old_status
  from public.academy_access_applications a
  where a.id = p_application_id
  for update;

  if v_old_status is null then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_old_status not in ('SUBMITTED','UNDER_REVIEW') then
    raise exception 'Application is no longer reviewable' using errcode = '23514';
  end if;

  update public.academy_access_applications
  set status = p_new_status,
      reviewed_by = v_actor,
      reviewed_at = now(),
      decision_note = case when p_new_status in ('APPROVED','REJECTED') then nullif(btrim(coalesce(p_decision_note,'')),'') else null end,
      approved_scope = case when p_new_status = 'APPROVED' then p_approved_scope else null end,
      updated_at = now()
  where id = p_application_id;

  v_event_type := case
    when p_new_status = 'APPROVED' then 'APPLICATION_APPROVED'
    when p_new_status = 'REJECTED' then 'APPLICATION_REJECTED'
    else 'APPLICATION_REVIEWED'
  end;
  insert into public.academy_access_events(application_id, actor_user_id, event_type, metadata)
  values (p_application_id, v_actor, v_event_type, jsonb_build_object('from',v_old_status,'to',p_new_status));

  return jsonb_build_object('application_id',p_application_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_review_access_application(uuid,text,text,jsonb) from public, anon;
grant execute on function public.academy_review_access_application(uuid,text,text) to authenticated;

create or replace function public.academy_register_access_code(
  p_actor_user_id uuid,
  p_application_id uuid,
  p_code_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_code_id uuid;
begin
  if not exists (
    select 1 from public.academy_memberships m
    where m.user_id = p_actor_user_id
      and m.membership_status = 'ACTIVE'
      and m.role in ('OWNER','ADMIN')
  ) then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (p_application_id,p_actor_user_id,'CODE_ISSUED',jsonb_build_object('expires_at',p_expires_at));

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;


create or replace function public.academy_revoke_access_code(
  p_code_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Revocation note is too long' using errcode = '22023';
  end if;

  update public.academy_access_codes
  set status = 'REVOKED', revoked_at = now()
  where id = p_code_id and status = 'ISSUED'
  returning application_id into v_application_id;

  if v_application_id is null then
    raise exception 'Active access code not found' using errcode = 'P0002';
  end if;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,'CODE_REVOKED',jsonb_build_object('note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('code_id',p_code_id,'status','REVOKED');
end;
$function$;

revoke all on function public.academy_revoke_access_code(uuid,text) from public, anon;
grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;
 or p_expires_at <= now() then
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,event_type)
  values (p_application_id,'CODE_ISSUED');

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;
),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  updated_at timestamptz not null default now()
);

alter table public.academy_access_submission_rate_limits enable row level security;
revoke all on table public.academy_access_submission_rate_limits from public, anon, authenticated;
grant all on table public.academy_access_submission_rate_limits to service_role;

create or replace function public.academy_consume_access_submission_rate_limit(
  p_ip_hash text,
  p_window_seconds integer,
  p_max_requests integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_window_started_at timestamptz;
  v_request_count integer;
  v_retry_after integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}(
  p_full_name text,
  p_email_normalized text,
  p_requested_scope text,
  p_motivation text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_application_id uuid;
begin
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 160
    or p_email_normalized is null
    or p_email_normalized <> lower(btrim(p_email_normalized))
    or char_length(p_email_normalized) > 254
    or p_requested_scope is null or char_length(btrim(p_requested_scope)) not between 1 and 120
    or (p_motivation is not null and char_length(p_motivation) > 2000) then
    raise exception 'Invalid application details' using errcode = '22023';
  end if;

  insert into public.academy_access_applications(
    full_name,email_normalized,requested_scope,motivation
  ) values (
    btrim(p_full_name),p_email_normalized,btrim(p_requested_scope),nullif(btrim(coalesce(p_motivation,'')),'')
  )
  returning id into v_application_id;

  insert into public.academy_access_events(application_id,event_type)
  values (v_application_id,'APPLICATION_SUBMITTED');

  return jsonb_build_object('accepted',true);
exception
  when unique_violation then
    -- Same public response for duplicate pending/approved addresses; do not reveal account/application existence.
    return jsonb_build_object('accepted',true);
end;
$function$;

revoke all on function public.academy_submit_access_application(text,text,text,text) from public, anon, authenticated;
grant execute on function public.academy_submit_access_application(text,text,text,text) to service_role;

create or replace function public.academy_review_access_application(
  p_application_id uuid,
  p_new_status text,
  p_decision_note text default null,
  p_approved_scope jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN') then
    raise exception 'Invalid application status' using errcode = '22023';
  end if;
  if p_new_status = 'APPROVED' and (p_approved_scope is null or jsonb_typeof(p_approved_scope) not in ('array','object')) then
    raise exception 'Approved access scope is required' using errcode = '22023';
  end if;
  if p_decision_note is not null and char_length(p_decision_note) > 1000 then
    raise exception 'Decision note is too long' using errcode = '22023';
  end if;

  select a.status into v_old_status
  from public.academy_access_applications a
  where a.id = p_application_id
  for update;

  if v_old_status is null then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_old_status not in ('SUBMITTED','UNDER_REVIEW') then
    raise exception 'Application is no longer reviewable' using errcode = '23514';
  end if;

  update public.academy_access_applications
  set status = p_new_status,
      reviewed_by = v_actor,
      reviewed_at = now(),
      decision_note = case when p_new_status in ('APPROVED','REJECTED') then nullif(btrim(coalesce(p_decision_note,'')),'') else null end,
      approved_scope = case when p_new_status = 'APPROVED' then p_approved_scope else null end,
      updated_at = now()
  where id = p_application_id;

  v_event_type := case
    when p_new_status = 'APPROVED' then 'APPLICATION_APPROVED'
    when p_new_status = 'REJECTED' then 'APPLICATION_REJECTED'
    else 'APPLICATION_REVIEWED'
  end;
  insert into public.academy_access_events(application_id, actor_user_id, event_type, metadata)
  values (p_application_id, v_actor, v_event_type, jsonb_build_object('from',v_old_status,'to',p_new_status));

  return jsonb_build_object('application_id',p_application_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_review_access_application(uuid,text,text,jsonb) from public, anon;
grant execute on function public.academy_review_access_application(uuid,text,text) to authenticated;

create or replace function public.academy_register_access_code(
  p_actor_user_id uuid,
  p_application_id uuid,
  p_code_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_code_id uuid;
begin
  if not exists (
    select 1 from public.academy_memberships m
    where m.user_id = p_actor_user_id
      and m.membership_status = 'ACTIVE'
      and m.role in ('OWNER','ADMIN')
  ) then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (p_application_id,p_actor_user_id,'CODE_ISSUED',jsonb_build_object('expires_at',p_expires_at));

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;


create or replace function public.academy_revoke_access_code(
  p_code_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Revocation note is too long' using errcode = '22023';
  end if;

  update public.academy_access_codes
  set status = 'REVOKED', revoked_at = now()
  where id = p_code_id and status = 'ISSUED'
  returning application_id into v_application_id;

  if v_application_id is null then
    raise exception 'Active access code not found' using errcode = 'P0002';
  end if;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,'CODE_REVOKED',jsonb_build_object('note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('code_id',p_code_id,'status','REVOKED');
end;
$function$;

revoke all on function public.academy_revoke_access_code(uuid,text) from public, anon;
grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;
 or p_expires_at <= now() then
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,event_type)
  values (p_application_id,'CODE_ISSUED');

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;

    or p_window_seconds not between 60 and 86400
    or p_max_requests not between 1 and 100 then
    raise exception 'Invalid rate limit parameters' using errcode = '22023';
  end if;

  insert into public.academy_access_submission_rate_limits as current_limit(
    ip_hash, window_started_at, request_count, updated_at
  ) values (
    p_ip_hash, v_now, 1, v_now
  )
  on conflict (ip_hash) do update
  set window_started_at = case
        when current_limit.window_started_at + make_interval(secs => p_window_seconds) <= v_now
          then v_now
        else current_limit.window_started_at
      end,
      request_count = case
        when current_limit.window_started_at + make_interval(secs => p_window_seconds) <= v_now
          then 1
        else current_limit.request_count + 1
      end,
      updated_at = v_now
  returning window_started_at, request_count
    into v_window_started_at, v_request_count;

  -- Opportunistic expiry bounds retention without requiring a scheduled job.
  if mod(hashtext(p_ip_hash)::bigint, 100) = 0 then
    delete from public.academy_access_submission_rate_limits
    where updated_at < v_now - interval '48 hours';
  end if;

  v_retry_after := greatest(
    0,
    ceil(extract(epoch from (
      v_window_started_at + make_interval(secs => p_window_seconds) - v_now
    )))::integer
  );

  return jsonb_build_object(
    'allowed', v_request_count <= p_max_requests,
    'retry_after_seconds', v_retry_after
  );
end;
$function$;

revoke all on function public.academy_consume_access_submission_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.academy_consume_access_submission_rate_limit(text,integer,integer) to service_role;

create or replace function public.academy_submit_access_application(
  p_full_name text,
  p_email_normalized text,
  p_requested_scope text,
  p_motivation text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_application_id uuid;
begin
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 160
    or p_email_normalized is null
    or p_email_normalized <> lower(btrim(p_email_normalized))
    or char_length(p_email_normalized) > 254
    or p_requested_scope is null or char_length(btrim(p_requested_scope)) not between 1 and 120
    or (p_motivation is not null and char_length(p_motivation) > 2000) then
    raise exception 'Invalid application details' using errcode = '22023';
  end if;

  insert into public.academy_access_applications(
    full_name,email_normalized,requested_scope,motivation
  ) values (
    btrim(p_full_name),p_email_normalized,btrim(p_requested_scope),nullif(btrim(coalesce(p_motivation,'')),'')
  )
  returning id into v_application_id;

  insert into public.academy_access_events(application_id,event_type)
  values (v_application_id,'APPLICATION_SUBMITTED');

  return jsonb_build_object('accepted',true);
exception
  when unique_violation then
    -- Same public response for duplicate pending/approved addresses; do not reveal account/application existence.
    return jsonb_build_object('accepted',true);
end;
$function$;

revoke all on function public.academy_submit_access_application(text,text,text,text) from public, anon, authenticated;
grant execute on function public.academy_submit_access_application(text,text,text,text) to service_role;

create or replace function public.academy_review_access_application(
  p_application_id uuid,
  p_new_status text,
  p_decision_note text default null,
  p_approved_scope jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN') then
    raise exception 'Invalid application status' using errcode = '22023';
  end if;
  if p_new_status = 'APPROVED' and (p_approved_scope is null or jsonb_typeof(p_approved_scope) not in ('array','object')) then
    raise exception 'Approved access scope is required' using errcode = '22023';
  end if;
  if p_decision_note is not null and char_length(p_decision_note) > 1000 then
    raise exception 'Decision note is too long' using errcode = '22023';
  end if;

  select a.status into v_old_status
  from public.academy_access_applications a
  where a.id = p_application_id
  for update;

  if v_old_status is null then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_old_status not in ('SUBMITTED','UNDER_REVIEW') then
    raise exception 'Application is no longer reviewable' using errcode = '23514';
  end if;

  update public.academy_access_applications
  set status = p_new_status,
      reviewed_by = v_actor,
      reviewed_at = now(),
      decision_note = case when p_new_status in ('APPROVED','REJECTED') then nullif(btrim(coalesce(p_decision_note,'')),'') else null end,
      approved_scope = case when p_new_status = 'APPROVED' then p_approved_scope else null end,
      updated_at = now()
  where id = p_application_id;

  v_event_type := case
    when p_new_status = 'APPROVED' then 'APPLICATION_APPROVED'
    when p_new_status = 'REJECTED' then 'APPLICATION_REJECTED'
    else 'APPLICATION_REVIEWED'
  end;
  insert into public.academy_access_events(application_id, actor_user_id, event_type, metadata)
  values (p_application_id, v_actor, v_event_type, jsonb_build_object('from',v_old_status,'to',p_new_status));

  return jsonb_build_object('application_id',p_application_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_review_access_application(uuid,text,text,jsonb) from public, anon;
grant execute on function public.academy_review_access_application(uuid,text,text) to authenticated;

create or replace function public.academy_register_access_code(
  p_actor_user_id uuid,
  p_application_id uuid,
  p_code_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_code_id uuid;
begin
  if not exists (
    select 1 from public.academy_memberships m
    where m.user_id = p_actor_user_id
      and m.membership_status = 'ACTIVE'
      and m.role in ('OWNER','ADMIN')
  ) then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (p_application_id,p_actor_user_id,'CODE_ISSUED',jsonb_build_object('expires_at',p_expires_at));

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;


create or replace function public.academy_revoke_access_code(
  p_code_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Revocation note is too long' using errcode = '22023';
  end if;

  update public.academy_access_codes
  set status = 'REVOKED', revoked_at = now()
  where id = p_code_id and status = 'ISSUED'
  returning application_id into v_application_id;

  if v_application_id is null then
    raise exception 'Active access code not found' using errcode = 'P0002';
  end if;

  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,'CODE_REVOKED',jsonb_build_object('note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('code_id',p_code_id,'status','REVOKED');
end;
$function$;

revoke all on function public.academy_revoke_access_code(uuid,text) from public, anon;
grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;
 or p_expires_at <= now() then
    raise exception 'Invalid access code parameters' using errcode = '22023';
  end if;

  select a.email_normalized into v_email
  from public.academy_access_applications a
  where a.id = p_application_id and a.status = 'APPROVED'
  for update;

  if v_email is null then
    raise exception 'Approved application not found' using errcode = 'P0002';
  end if;

  update public.academy_access_codes
  set status = case when expires_at <= now() then 'EXPIRED' else 'REVOKED' end,
      revoked_at = case when expires_at <= now() then null else now() end
  where application_id = p_application_id and status = 'ISSUED';

  insert into public.academy_access_codes(application_id,email_normalized,code_hash,expires_at)
  values (p_application_id,v_email,p_code_hash,p_expires_at)
  returning id into v_code_id;

  insert into public.academy_access_events(application_id,event_type)
  values (p_application_id,'CODE_ISSUED');

  return v_code_id;
end;
$function$;

revoke all on function public.academy_register_access_code(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.academy_register_access_code(uuid,text,timestamptz) to service_role;

create or replace function public.academy_manage_learner_entitlement(
  p_user_id uuid,
  p_new_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_application_id uuid;
  v_old_status text;
  v_event_type text;
begin
  if v_actor is null or not public.academy_is_owner_or_admin() then
    raise exception 'Active Owner or Admin role required' using errcode = '42501';
  end if;
  if p_new_status not in ('ACTIVE','SUSPENDED','REVOKED') then
    raise exception 'Invalid entitlement status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception 'Audit note is too long' using errcode = '22023';
  end if;

  select e.application_id,e.status into v_application_id,v_old_status
  from public.academy_learner_entitlements e
  where e.user_id = p_user_id
  for update;

  if v_application_id is null then
    raise exception 'Learner entitlement not found' using errcode = 'P0002';
  end if;
  if v_old_status = 'REVOKED' then
    raise exception 'Revoked entitlements cannot be reactivated' using errcode = '23514';
  end if;

  update public.academy_learner_entitlements
  set status = p_new_status, updated_at = now()
  where user_id = p_user_id;

  v_event_type := case
    when p_new_status = 'REVOKED' then 'ENTITLEMENT_REVOKED'
    when p_new_status = 'SUSPENDED' then 'ENTITLEMENT_SUSPENDED'
    else 'ENTITLEMENT_REACTIVATED'
  end;
  insert into public.academy_access_events(application_id,actor_user_id,event_type,metadata)
  values (v_application_id,v_actor,v_event_type,jsonb_build_object('from',v_old_status,'to',p_new_status,'note',left(coalesce(p_note,''),1000)));

  return jsonb_build_object('user_id',p_user_id,'status',p_new_status);
end;
$function$;

revoke all on function public.academy_manage_learner_entitlement(uuid,text,text) from public, anon;
grant execute on function public.academy_manage_learner_entitlement(uuid,text,text) to authenticated;

commit;
