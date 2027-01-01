
alter table public.academy_editorial_events alter column entity_id drop not null;

alter table public.content_items drop constraint content_items_check;
alter table public.content_items add constraint content_items_published_visibility_check
check (
  (status = 'PUBLISHED' and editorial_status = 'PUBLISHED'
    and visibility in ('PUBLIC','DISCOVERABLE') and published_at is not null)
  or status <> 'PUBLISHED'
);

create or replace function public.academy_validate_content_release(p_content_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_content public.content_items%rowtype;
 v_errors jsonb := '[]'::jsonb;
 v_department_count integer;
 v_primary_count integer;
 v_domain_count integer;
 v_node_id uuid;
begin
 select * into v_content from public.content_items where id=p_content_id;
 if not found then
   return jsonb_build_object('valid',false,'errors',jsonb_build_array('CONTENT_NOT_FOUND'));
 end if;

 if nullif(btrim(v_content.title),'') is null then
   v_errors := v_errors || jsonb_build_array('TITLE_REQUIRED');
 end if;
 if nullif(btrim(v_content.slug),'') is null then
   v_errors := v_errors || jsonb_build_array('SLUG_REQUIRED');
 end if;
 if nullif(btrim(v_content.resource_type),'') is null then
   v_errors := v_errors || jsonb_build_array('RESOURCE_TYPE_REQUIRED');
 end if;
 if nullif(btrim(v_content.language_code),'') is null then
   v_errors := v_errors || jsonb_build_array('LANGUAGE_CODE_REQUIRED');
 end if;
 if v_content.editorial_status <> 'APPROVED' then
   v_errors := v_errors || jsonb_build_array('CONTENT_NOT_APPROVED');
 end if;

 select count(*),count(*) filter(where is_primary)
 into v_department_count,v_primary_count
 from public.content_department_links where content_id=p_content_id;
 if v_department_count=0 then
   v_errors := v_errors || jsonb_build_array('DEPARTMENT_LINK_REQUIRED');
 elsif v_primary_count<>1 then
   v_errors := v_errors || jsonb_build_array('EXACTLY_ONE_PRIMARY_DEPARTMENT_REQUIRED');
 end if;

 if exists (
   select 1 from public.content_department_links l
   join public.departments d on d.code=l.department_code
   where l.content_id=p_content_id and d.status<>'PUBLISHED'
 ) then
   v_errors := v_errors || jsonb_build_array('ALL_DEPARTMENTS_MUST_BE_PUBLISHED');
 end if;

 select count(*) into v_domain_count
 from public.content_domain_links where content_id=p_content_id;
 if v_domain_count=0 then
   v_errors := v_errors || jsonb_build_array('DOMAIN_LINK_REQUIRED');
 end if;

 if exists (
   select 1
   from public.content_domain_links l
   join public.domains d on d.code=l.domain_code
   where l.content_id=p_content_id
     and (d.status<>'PUBLISHED' or not exists (
       select 1 from public.content_department_links dl
       where dl.content_id=p_content_id and dl.department_code=d.department_code
     ))
 ) then
   v_errors := v_errors || jsonb_build_array('DOMAINS_MUST_BE_PUBLISHED_AND_MATCH_LINKED_DEPARTMENTS');
 end if;

 select n.id into v_node_id
 from public.atlas_nodes n
 where n.entity_type in ('MODULE','CONTENT')
   and n.entity_key=v_content.business_id
   and n.status='DRAFT';
 if v_node_id is null then
   v_errors := v_errors || jsonb_build_array('ATLAS_MODULE_NODE_MISSING_OR_NOT_DRAFT');
 else
   if exists (
     select 1 from public.content_domain_links l
     join public.domains d on d.code=l.domain_code
     join public.atlas_nodes dn on dn.entity_type='DOMAIN' and dn.entity_key=d.code
     where l.content_id=p_content_id
       and not exists (
         select 1 from public.atlas_edges e
         where e.source_node_id=v_node_id and e.target_node_id=dn.id
           and e.relation_type='USES'
       )
   ) then
     v_errors := v_errors || jsonb_build_array('ATLAS_USES_EDGE_MISSING_FOR_LINKED_DOMAIN');
   end if;
 end if;

 return jsonb_build_object('valid',jsonb_array_length(v_errors)=0,'errors',v_errors);
end;
$$;

revoke all on function public.academy_validate_content_release(uuid) from public,anon,authenticated;

create or replace function public.academy_publish_content_item(
 p_content_id uuid,p_visibility text default 'PUBLIC',p_note text default ''
) returns void language plpgsql security definer set search_path=''
as $$
declare
 v_uid uuid:=auth.uid();
 v_old jsonb;
 v_new jsonb;
 v_node_id uuid;
 v_business_id text;
 v_validation jsonb;
begin
 perform public.academy_assert_role(array['OWNER','ADMIN']);
 if p_visibility is null or p_visibility not in ('PUBLIC','DISCOVERABLE') then
  raise exception 'Published content must be PUBLIC or DISCOVERABLE' using errcode='22023';
 end if;
 select to_jsonb(c),c.business_id into v_old,v_business_id
 from public.content_items c where c.id=p_content_id and c.status='DRAFT' for update;
 if v_old is null then raise exception 'Draft content not found' using errcode='P0002'; end if;

 v_validation:=public.academy_validate_content_release(p_content_id);
 if coalesce((v_validation->>'valid')::boolean,false)=false then
   raise exception 'Content release validation failed: %',v_validation->'errors' using errcode='23514';
 end if;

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
 insert into public.academy_editorial_events(actor_user_id,entity_type,entity_id,entity_key,action,old_data,new_data,note)
 values(v_uid,'CONTENT_ITEM',p_content_id,v_business_id,'PUBLISHED',v_old,v_new,coalesce(p_note,''));
end;
$$;

revoke all on function public.academy_publish_content_item(uuid,text,text) from public,anon,authenticated;
grant execute on function public.academy_publish_content_item(uuid,text,text) to authenticated;
