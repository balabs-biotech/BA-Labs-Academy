
alter table public.academy_editorial_events
  drop constraint academy_editorial_events_entity_type_check;
alter table public.academy_editorial_events
  add constraint academy_editorial_events_entity_type_check
  check (entity_type in ('CONTENT_ITEM','DEPARTMENT','DOMAIN','ATLAS_NODE','ATLAS_EDGE'));
alter table public.academy_editorial_events
  add column entity_key text;

create or replace function public.academy_publish_department(
  p_department_code text,p_visibility text default 'PUBLIC',p_note text default ''
) returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_old jsonb; v_new jsonb; v_node_id uuid;
begin
  perform public.academy_assert_role(array['OWNER','ADMIN']);
  if p_visibility is null or p_visibility not in ('PUBLIC','DISCOVERABLE') then
    raise exception 'Visibility must be PUBLIC or DISCOVERABLE' using errcode='22023';
  end if;
  select to_jsonb(d) into v_old from public.departments d
  where d.code=p_department_code and d.status='DRAFT' for update;
  if v_old is null then raise exception 'Draft department not found' using errcode='P0002'; end if;
  select n.id into v_node_id from public.atlas_nodes n
  where n.entity_type='DEPARTMENT' and n.entity_key=p_department_code and n.status='DRAFT'
  for update;
  if v_node_id is null then raise exception 'Matching Atlas department node is missing or not draft' using errcode='23514'; end if;
  update public.departments set status='PUBLISHED',visibility=p_visibility,updated_at=now()
    where code=p_department_code;
  update public.atlas_nodes set status='PUBLISHED',visibility=p_visibility,updated_at=now()
    where id=v_node_id;
  update public.atlas_edges set status='PUBLISHED'
    where status='DRAFT' and (source_node_id=v_node_id or target_node_id=v_node_id)
      and (select status from public.atlas_nodes where id=source_node_id)='PUBLISHED'
      and (select status from public.atlas_nodes where id=target_node_id)='PUBLISHED';
  select to_jsonb(d) into v_new from public.departments d where d.code=p_department_code;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_key,action,old_data,new_data,note)
  values(v_uid,'DEPARTMENT',p_department_code,'PUBLISHED',v_old,v_new,coalesce(p_note,''));
end;
$$;

create or replace function public.academy_publish_domain(
  p_domain_code text,p_visibility text default 'PUBLIC',p_note text default ''
) returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_old jsonb; v_new jsonb; v_node_id uuid; v_department_code text;
begin
  perform public.academy_assert_role(array['OWNER','ADMIN']);
  if p_visibility is null or p_visibility not in ('PUBLIC','DISCOVERABLE') then
    raise exception 'Visibility must be PUBLIC or DISCOVERABLE' using errcode='22023';
  end if;
  select to_jsonb(d),d.department_code into v_old,v_department_code
  from public.domains d where d.code=p_domain_code and d.status='DRAFT' for update;
  if v_old is null then raise exception 'Draft domain not found' using errcode='P0002'; end if;
  if not exists(select 1 from public.departments d where d.code=v_department_code and d.status='PUBLISHED') then
    raise exception 'Parent department must be published first' using errcode='23514';
  end if;
  select n.id into v_node_id from public.atlas_nodes n
  where n.entity_type='DOMAIN' and n.entity_key=p_domain_code and n.status='DRAFT'
  for update;
  if v_node_id is null then raise exception 'Matching Atlas domain node is missing or not draft' using errcode='23514'; end if;
  update public.domains set status='PUBLISHED',visibility=p_visibility,updated_at=now()
    where code=p_domain_code;
  update public.atlas_nodes set status='PUBLISHED',visibility=p_visibility,updated_at=now()
    where id=v_node_id;
  update public.atlas_edges set status='PUBLISHED'
    where status='DRAFT' and (source_node_id=v_node_id or target_node_id=v_node_id)
      and (select status from public.atlas_nodes where id=source_node_id)='PUBLISHED'
      and (select status from public.atlas_nodes where id=target_node_id)='PUBLISHED';
  select to_jsonb(d) into v_new from public.domains d where d.code=p_domain_code;
  insert into public.academy_editorial_events(actor_user_id,entity_type,entity_key,action,old_data,new_data,note)
  values(v_uid,'DOMAIN',p_domain_code,'PUBLISHED',v_old,v_new,coalesce(p_note,''));
end;
$$;

create or replace function public.academy_publish_content_item(
 p_content_id uuid,p_visibility text default 'PUBLIC',p_note text default ''
) returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_old jsonb; v_new jsonb; v_node_id uuid; v_business_id text;
begin
 perform public.academy_assert_role(array['OWNER','ADMIN']);
 if p_visibility is null or p_visibility not in ('PUBLIC','DISCOVERABLE') then
  raise exception 'Published content must be PUBLIC or DISCOVERABLE' using errcode='22023';
 end if;
 select to_jsonb(c),c.business_id into v_old,v_business_id
 from public.content_items c where c.id=p_content_id and c.status='DRAFT' and c.editorial_status='APPROVED' for update;
 if v_old is null then raise exception 'Approved content not found' using errcode='P0002'; end if;
 if not exists (
   select 1 from public.content_department_links l join public.departments d on d.code=l.department_code
   where l.content_id=p_content_id and d.status='PUBLISHED'
 ) then raise exception 'At least one linked department must be published' using errcode='23514'; end if;
 if exists (
   select 1 from public.content_department_links l join public.departments d on d.code=l.department_code
   where l.content_id=p_content_id and d.status<>'PUBLISHED'
 ) then raise exception 'All linked departments must be published' using errcode='23514'; end if;
 if not exists (
   select 1 from public.content_domain_links l join public.domains d on d.code=l.domain_code
   where l.content_id=p_content_id and d.status='PUBLISHED'
 ) then raise exception 'At least one linked domain must be published' using errcode='23514'; end if;
 if exists (
   select 1 from public.content_domain_links l join public.domains d on d.code=l.domain_code
   where l.content_id=p_content_id and d.status<>'PUBLISHED'
 ) then raise exception 'All linked domains must be published' using errcode='23514'; end if;
 select n.id into v_node_id from public.atlas_nodes n
 where n.entity_type in ('MODULE','CONTENT') and n.entity_key=v_business_id and n.status='DRAFT'
 for update;
 if v_node_id is null then raise exception 'Matching Atlas content/module node is missing or not draft' using errcode='23514'; end if;
 update public.content_items set editorial_status='PUBLISHED',status='PUBLISHED',visibility=p_visibility,
   published_at=now(),updated_at=now() where id=p_content_id;
 update public.atlas_nodes set status='PUBLISHED',visibility=p_visibility,updated_at=now() where id=v_node_id;
 update public.atlas_edges set status='PUBLISHED'
 where status='DRAFT' and (source_node_id=v_node_id or target_node_id=v_node_id)
   and (select status from public.atlas_nodes where id=source_node_id)='PUBLISHED'
   and (select status from public.atlas_nodes where id=target_node_id)='PUBLISHED';
 select to_jsonb(c) into v_new from public.content_items c where c.id=p_content_id;
 insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,action,old_data,new_data,note)
 values(v_uid,'CONTENT_ITEM',p_content_id,'PUBLISHED',v_old,v_new,coalesce(p_note,''));
end;
$$;

revoke all on function public.academy_publish_department(text,text,text) from public,anon,authenticated;
revoke all on function public.academy_publish_domain(text,text,text) from public,anon,authenticated;
grant execute on function public.academy_publish_department(text,text,text) to authenticated;
grant execute on function public.academy_publish_domain(text,text,text) to authenticated;
grant execute on function public.academy_publish_content_item(uuid,text,text) to authenticated;
