
create table public.academy_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('OWNER','ADMIN','EDITOR','REVIEWER')),
  membership_status text not null default 'ACTIVE'
    check (membership_status in ('ACTIVE','SUSPENDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.academy_memberships enable row level security;

revoke all on table public.academy_memberships from anon, authenticated;
grant select on table public.academy_memberships to authenticated;
grant all on table public.academy_memberships to service_role;

create policy "Members can read their own Academy membership"
on public.academy_memberships
for select
to authenticated
using ((select auth.uid()) is not null and user_id = (select auth.uid()));
