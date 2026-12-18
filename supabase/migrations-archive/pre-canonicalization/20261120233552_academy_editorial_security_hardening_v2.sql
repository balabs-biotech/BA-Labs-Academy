
revoke execute on function public.academy_assert_role(text[]) from public,anon,authenticated;
create policy academy_editorial_events_deny_direct_access
on public.academy_editorial_events
for all to authenticated
using (false)
with check (false);
