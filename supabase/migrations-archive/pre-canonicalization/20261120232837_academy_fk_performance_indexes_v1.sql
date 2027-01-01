create index if not exists atlas_edges_target_node_id_idx on public.atlas_edges (target_node_id);
create index if not exists content_department_links_department_code_idx on public.content_department_links (department_code);
create index if not exists content_domain_links_domain_code_idx on public.content_domain_links (domain_code);