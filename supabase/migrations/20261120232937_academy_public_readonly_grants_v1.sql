revoke insert, update, delete, truncate, references, trigger
on table public.departments, public.domains, public.content_items,
public.content_department_links, public.content_domain_links,
public.atlas_nodes, public.atlas_edges
from anon, authenticated;
grant select on table public.departments, public.domains, public.content_items,
public.content_department_links, public.content_domain_links,
public.atlas_nodes, public.atlas_edges to anon;
