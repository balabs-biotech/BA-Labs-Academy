
create table public.academy_editorial_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  entity_type text not null check (entity_type in ('CONTENT_ITEM')),
  entity_id uuid not null,
  action text not null check (action in ('CREATED','UPDATED','SUBMITTED_FOR_REVIEW','APPROVED','CHANGES_REQUESTED','PUBLISHED')),
  old_data jsonb,
  new_data jsonb,
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.academy_editorial_events enable row level security;
revoke all on table public.academy_editorial_events from anon, authenticated;
grant all on table public.academy_editorial_events to service_role;

create or replace function public.academy_create_content_draft(
  p_business_id text,
  p_slug text,
  p_title text,
  p_summary text,
  p_resource_type text,
  p_language_code text default 'fr',
  p_learning_level text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_role text;
  v_new jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.academy_memberships
    where user_id=v_uid and membership_status='ACTIVE';
  if v_role not in ('OWNER','ADMIN','EDITOR') then
    raise exception 'Active editor membership required' using errcode='42501';
  end if;
  if nullif(btrim(p_business_id),'') is null or nullif(btrim(p_slug),'') is null
     or nullif(btrim(p_title),'') is null or nullif(btrim(p_resource_type),'') is null then
    raise exception 'business_id, slug, title and resource_type are required' using errcode='22023';
  end if;
  insert into public.content_items
    (business_id,slug,title,summary,resource_type,language_code,learning_level,editorial_status,status,visibility)
  values
    (btrim(p_business_id),btrim(p_slug),btrim(p_title),coalesce(p_summary,''),btrim(p_resource_type),
     coalesce(nullif(btrim(p_language_code),''),'fr'),p_learning_level,'DRAFT','DRAFT','INTERNAL')
  returning id into v_id;
  select to_jsonb(c) into v_new from public.content_items c where c.id=v_id;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,new_data)
  values(v_uid,'CONTENT_ITEM',v_id,'CREATED',v_new);
  return v_id;
end;
$$;

create or replace function public.academy_update_content_draft(
  p_content_id uuid,
  p_title text,
  p_summary text,
  p_resource_type text,
  p_language_code text,
  p_learning_level text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_old jsonb;
  v_new jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.academy_memberships
    where user_id=v_uid and membership_status='ACTIVE';
  if v_role not in ('OWNER','ADMIN','EDITOR') then
    raise exception 'Active editor membership required' using errcode='42501';
  end if;
  select to_jsonb(c) into v_old from public.content_items c
    where c.id=p_content_id and c.status='DRAFT'
      and c.editorial_status in ('PLANNED','OUTLINE','DRAFT')
  for update;
  if v_old is null then raise exception 'Editable draft not found' using errcode='P0002'; end if;
  update public.content_items set
    title=btrim(p_title), summary=coalesce(p_summary,''), resource_type=btrim(p_resource_type),
    language_code=coalesce(nullif(btrim(p_language_code),''),'fr'),
    learning_level=p_learning_level, updated_at=now()
  where id=p_content_id;
  select to_jsonb(c) into v_new from public.content_items c where c.id=p_content_id;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,old_data,new_data)
  values(v_uid,'CONTENT_ITEM',p_content_id,'UPDATED',v_old,v_new);
end;
$$;

create or replace function public.academy_submit_content_for_review(
  p_content_id uuid,
  p_note text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_old jsonb;
  v_new jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.academy_memberships
    where user_id=v_uid and membership_status='ACTIVE';
  if v_role not in ('OWNER','ADMIN','EDITOR') then
    raise exception 'Active editor membership required' using errcode='42501';
  end if;
  select to_jsonb(c) into v_old from public.content_items c
    where c.id=p_content_id and c.status='DRAFT'
      and c.editorial_status in ('DRAFT','OUTLINE')
  for update;
  if v_old is null then raise exception 'Submittable draft not found' using errcode='P0002'; end if;
  update public.content_items set editorial_status='REVIEW',updated_at=now()
    where id=p_content_id;
  select to_jsonb(c) into v_new from public.content_items c where c.id=p_content_id;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,old_data,new_data,note)
  values(v_uid,'CONTENT_ITEM',p_content_id,'SUBMITTED_FOR_REVIEW',v_old,v_new,coalesce(p_note,''));
end;
$$;

create or replace function public.academy_review_content_item(
  p_content_id uuid,
  p_decision text,
  p_note text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_old jsonb;
  v_new jsonb;
  v_action text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.academy_memberships
    where user_id=v_uid and membership_status='ACTIVE';
  if v_role not in ('OWNER','ADMIN','REVIEWER') then
    raise exception 'Active reviewer membership required' using errcode='42501';
  end if;
  if p_decision not in ('APPROVE','REQUEST_CHANGES') then
    raise exception 'Decision must be APPROVE or REQUEST_CHANGES' using errcode='22023';
  end if;
  select to_jsonb(c) into v_old from public.content_items c
    where c.id=p_content_id and c.status='DRAFT' and c.editorial_status='REVIEW'
  for update;
  if v_old is null then raise exception 'Content awaiting review not found' using errcode='P0002'; end if;
  if p_decision='APPROVE' then
    update public.content_items set editorial_status='APPROVED',updated_at=now() where id=p_content_id;
    v_action := 'APPROVED';
  else
    update public.content_items set editorial_status='DRAFT',updated_at=now() where id=p_content_id;
    v_action := 'CHANGES_REQUESTED';
  end if;
  select to_jsonb(c) into v_new from public.content_items c where c.id=p_content_id;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,old_data,new_data,note)
  values(v_uid,'CONTENT_ITEM',p_content_id,v_action,v_old,v_new,coalesce(p_note,''));
end;
$$;

create or replace function public.academy_publish_content_item(
  p_content_id uuid,
  p_visibility text default 'PUBLIC',
  p_note text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_old jsonb;
  v_new jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.academy_memberships
    where user_id=v_uid and membership_status='ACTIVE';
  if v_role not in ('OWNER','ADMIN') then
    raise exception 'Active administrator membership required' using errcode='42501';
  end if;
  if p_visibility not in ('PUBLIC','DISCOVERABLE') then
    raise exception 'Published content must be PUBLIC or DISCOVERABLE' using errcode='22023';
  end if;
  select to_jsonb(c) into v_old from public.content_items c
    where c.id=p_content_id and c.status='DRAFT' and c.editorial_status='APPROVED'
  for update;
  if v_old is null then raise exception 'Approved content not found' using errcode='P0002'; end if;
  update public.content_items set
    editorial_status='PUBLISHED',status='PUBLISHED',visibility=p_visibility,
    published_at=now(),updated_at=now()
  where id=p_content_id;
  select to_jsonb(c) into v_new from public.content_items c where c.id=p_content_id;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,old_data,new_data,note)
  values(v_uid,'CONTENT_ITEM',p_content_id,'PUBLISHED',v_old,v_new,coalesce(p_note,''));
end;
$$;

revoke all on function public.academy_create_content_draft(text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.academy_update_content_draft(uuid,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.academy_submit_content_for_review(uuid,text) from public, anon, authenticated;
revoke all on function public.academy_review_content_item(uuid,text,text) from public, anon, authenticated;
revoke all on function public.academy_publish_content_item(uuid,text,text) from public, anon, authenticated;

grant execute on function public.academy_create_content_draft(text,text,text,text,text,text,text) to authenticated;
grant execute on function public.academy_update_content_draft(uuid,text,text,text,text,text) to authenticated;
grant execute on function public.academy_submit_content_for_review(uuid,text) to authenticated;
grant execute on function public.academy_review_content_item(uuid,text,text) to authenticated;
grant execute on function public.academy_publish_content_item(uuid,text,text) to authenticated;
