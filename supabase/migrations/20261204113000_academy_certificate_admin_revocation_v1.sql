-- Provide a controlled, audited revocation path for issued Academy certificates.
alter table public.academy_editorial_events
 drop constraint if exists academy_editorial_events_action_check;

alter table public.academy_editorial_events
 add constraint academy_editorial_events_action_check
 check(action in (
  'CREATED','UPDATED','SUBMITTED_FOR_REVIEW','APPROVED','CHANGES_REQUESTED','PUBLISHED',
  'MEMBER_CREATED','MEMBER_UPDATED','ASSESSMENT_SAVED','ASSESSMENT_PUBLISHED',
  'CERTIFICATE_ISSUED','CERTIFICATE_REVOKED'
 ));

create or replace function public.academy_revoke_certificate(
 p_certificate_id uuid,
 p_reason text
) returns boolean
language plpgsql
security definer
set search_path=''
as $function$
declare
 v_actor uuid:=auth.uid();
 v_certificate public.academy_certificates%rowtype;
begin
 if v_actor is null then
  raise exception 'Authentication required' using errcode='42501';
 end if;

 perform public.academy_assert_role(array['OWNER','ADMIN']);

 if p_certificate_id is null
  or length(trim(coalesce(p_reason,'')))<10
  or length(trim(coalesce(p_reason,'')))>500 then
  raise exception 'A certificate ID and a reason between 10 and 500 characters are required'
   using errcode='22023';
 end if;

 select * into v_certificate
 from public.academy_certificates
 where id=p_certificate_id
 for update;

 if not found then
  raise exception 'Certificate not found' using errcode='P0002';
 end if;

 -- Revocation is idempotent and cannot be undone by this RPC.
 if v_certificate.revoked_at is not null then
  return false;
 end if;

 update public.academy_certificates
 set revoked_at=now()
 where id=p_certificate_id;

 insert into public.academy_editorial_events(
  actor_user_id,entity_type,entity_id,entity_key,action,old_data,new_data,note
 )
 values(
  v_actor,'CERTIFICATE',v_certificate.id,v_certificate.certificate_code,
  'CERTIFICATE_REVOKED',
  jsonb_build_object('revoked_at',null,'certificate_code',v_certificate.certificate_code),
  jsonb_build_object('revoked_at',now(),'certificate_code',v_certificate.certificate_code),
  trim(p_reason)
 );

 return true;
end;$function$;

revoke all on function public.academy_revoke_certificate(uuid,text) from public,anon;
grant execute on function public.academy_revoke_certificate(uuid,text) to authenticated;
