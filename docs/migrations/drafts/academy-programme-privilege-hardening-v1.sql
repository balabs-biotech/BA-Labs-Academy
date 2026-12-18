-- Academy programme structure least-privilege hardening
-- DRAFT ONLY: do not execute against production until migration history is reconciled
-- and this patch is reviewed with the application write paths.
begin;

-- These are base tables, not views. Current frontend programme writes use the
-- SECURITY DEFINER academy_save_program_draft RPC; public/editorial reads remain
-- SELECT-only through RLS.
revoke all privileges on table
  public.academy_programs,
  public.academy_program_nodes,
  public.academy_program_departments,
  public.academy_program_domains
from anon, authenticated;

grant select on table
  public.academy_programs,
  public.academy_program_nodes,
  public.academy_program_departments,
  public.academy_program_domains
to anon, authenticated;

-- Do not revoke service_role or object-owner privileges: the approved server
-- and SECURITY DEFINER editorial RPC path still needs to perform writes.

-- Fail closed if a future schema drift turns any target into a non-table object.
do $$
declare
  v_name text;
  v_kind "char";
begin
  foreach v_name in array array[
    'academy_programs',
    'academy_program_nodes',
    'academy_program_departments',
    'academy_program_domains'
  ] loop
    select c.relkind into v_kind
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = v_name;

    if v_kind is distinct from 'r' and v_kind is distinct from 'p' then
      raise exception 'Expected base/partitioned table public.%, found relkind %', v_name, v_kind;
    end if;

    if has_table_privilege('anon', format('public.%I', v_name), 'TRUNCATE')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'TRUNCATE')
       or has_table_privilege('anon', format('public.%I', v_name), 'INSERT')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'INSERT')
       or has_table_privilege('anon', format('public.%I', v_name), 'UPDATE')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'UPDATE')
       or has_table_privilege('anon', format('public.%I', v_name), 'DELETE')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'DELETE')
       or has_table_privilege('anon', format('public.%I', v_name), 'REFERENCES')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'REFERENCES')
       or has_table_privilege('anon', format('public.%I', v_name), 'TRIGGER')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'TRIGGER')
       or has_table_privilege('anon', format('public.%I', v_name), 'MAINTAIN')
       or has_table_privilege('authenticated', format('public.%I', v_name), 'MAINTAIN') then
      raise exception 'Unexpected client DML/TRUNCATE privilege remains on public.%', v_name;
    end if;

    if not has_table_privilege('anon', format('public.%I', v_name), 'SELECT')
       or not has_table_privilege('authenticated', format('public.%I', v_name), 'SELECT') then
      raise exception 'Expected client SELECT privilege missing on public.%', v_name;
    end if;
  end loop;
end;
$$;

commit;
