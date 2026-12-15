
create or replace function public.academy_bootstrap_first_owner(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
 if p_user_id is null then
   raise exception 'User id is required' using errcode='22023';
 end if;
 if not exists(select 1 from auth.users where id=p_user_id) then
   raise exception 'Auth user does not exist' using errcode='P0002';
 end if;
 if exists(select 1 from public.academy_memberships) then
   raise exception 'Bootstrap closed: an Academy membership already exists' using errcode='55000';
 end if;
 insert into public.academy_memberships(user_id,role,membership_status)
 values(p_user_id,'OWNER','ACTIVE');
end;
$$;
revoke all on function public.academy_bootstrap_first_owner(uuid) from public,anon,authenticated;
grant execute on function public.academy_bootstrap_first_owner(uuid) to service_role;
