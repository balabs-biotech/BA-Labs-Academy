begin;

create extension if not exists pgcrypto;

create table public.departments (
  code text primary key,
  slug text not null unique,
  title text not null,
  summary text not null default '',
  color_token text not null,
  sort_order integer not null,
  status text not null default 'DRAFT'
    check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  visibility text not null default 'INTERNAL'
    check (visibility in ('PUBLIC','DISCOVERABLE','RESTRICTED','INTERNAL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.domains (
  code text primary key,
  slug text not null unique,
  department_code text not null references public.departments(code),
  title text not null,
  summary text not null default '',
  sort_order integer not null,
  status text not null default 'DRAFT'
    check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  visibility text not null default 'INTERNAL'
    check (visibility in ('PUBLIC','DISCOVERABLE','RESTRICTED','INTERNAL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  business_id text not null unique,
  slug text not null unique,
  title text not null,
  summary text not null default '',
  resource_type text not null,
  language_code text not null default 'fr',
  learning_level text,
  editorial_status text not null default 'PLANNED'
    check (editorial_status in
      ('PLANNED','OUTLINE','DRAFT','REVIEW','APPROVED','PUBLISHED','ARCHIVED')),
  status text not null default 'DRAFT'
    check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  visibility text not null default 'INTERNAL'
    check (visibility in ('PUBLIC','DISCOVERABLE','RESTRICTED','INTERNAL')),
  destination_url text,
  version_label text not null default '0.1',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'PUBLISHED' and editorial_status = 'PUBLISHED'
      and visibility = 'PUBLIC' and published_at is not null)
    or status <> 'PUBLISHED'
  )
);

create table public.content_department_links (
  content_id uuid not null references public.content_items(id) on delete cascade,
  department_code text not null references public.departments(code),
  is_primary boolean not null default false,
  primary key (content_id, department_code)
);

create table public.content_domain_links (
  content_id uuid not null references public.content_items(id) on delete cascade,
  domain_code text not null references public.domains(code),
  primary key (content_id, domain_code)
);

create table public.atlas_nodes (
  id uuid primary key default gen_random_uuid(),
  node_key text not null unique,
  entity_type text not null
    check (entity_type in ('DEPARTMENT','DOMAIN','CONTENT','PATHWAY','MODULE','LESSON','SKILL','PROJECT')),
  entity_key text not null,
  title_override text,
  visibility text not null default 'INTERNAL'
    check (visibility in ('PUBLIC','DISCOVERABLE','RESTRICTED','INTERNAL')),
  status text not null default 'DRAFT'
    check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  position_x double precision,
  position_y double precision,
  layout_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_key)
);

create table public.atlas_edges (
  id uuid primary key default gen_random_uuid(),
  source_node_id uuid not null references public.atlas_nodes(id) on delete cascade,
  target_node_id uuid not null references public.atlas_nodes(id) on delete cascade,
  relation_type text not null
    check (relation_type in
      ('BELONGS_TO','RELATED_TO','SUPPORTS','REQUIRES','APPLIES_TO','DEEPENS','USES','ASSESSES')),
  rationale text not null default '',
  status text not null default 'DRAFT'
    check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  created_at timestamptz not null default now(),
  check (source_node_id <> target_node_id),
  unique (source_node_id, target_node_id, relation_type)
);

create index domains_department_sort_idx
  on public.domains (department_code, sort_order);

create index content_items_publication_idx
  on public.content_items (status, visibility, published_at);

create index atlas_nodes_publication_idx
  on public.atlas_nodes (status, visibility, entity_type);

create index atlas_edges_publication_idx
  on public.atlas_edges (status, relation_type);

alter table public.departments enable row level security;
alter table public.domains enable row level security;
alter table public.content_items enable row level security;
alter table public.content_department_links enable row level security;
alter table public.content_domain_links enable row level security;
alter table public.atlas_nodes enable row level security;
alter table public.atlas_edges enable row level security;

create policy "Public can read published departments"
on public.departments for select to anon
using (status = 'PUBLISHED' and visibility = 'PUBLIC');

create policy "Public can read published domains"
on public.domains for select to anon
using (status = 'PUBLISHED' and visibility = 'PUBLIC');

create policy "Public can read published content"
on public.content_items for select to anon
using (
  status = 'PUBLISHED'
  and editorial_status = 'PUBLISHED'
  and visibility = 'PUBLIC'
  and published_at is not null
);

create policy "Public can read links for published content"
on public.content_department_links for select to anon
using (
  exists (
    select 1 from public.content_items c
    where c.id = content_id
      and c.status = 'PUBLISHED'
      and c.editorial_status = 'PUBLISHED'
      and c.visibility = 'PUBLIC'
      and c.published_at is not null
  )
);

create policy "Public can read domain links for published content"
on public.content_domain_links for select to anon
using (
  exists (
    select 1 from public.content_items c
    where c.id = content_id
      and c.status = 'PUBLISHED'
      and c.editorial_status = 'PUBLISHED'
      and c.visibility = 'PUBLIC'
      and c.published_at is not null
  )
);

create policy "Public can read published Atlas nodes"
on public.atlas_nodes for select to anon
using (status = 'PUBLISHED' and visibility = 'PUBLIC');

create policy "Public can read edges between published Atlas nodes"
on public.atlas_edges for select to anon
using (
  status = 'PUBLISHED'
  and exists (
    select 1 from public.atlas_nodes s
    where s.id = source_node_id and s.status = 'PUBLISHED' and s.visibility = 'PUBLIC'
  )
  and exists (
    select 1 from public.atlas_nodes t
    where t.id = target_node_id and t.status = 'PUBLISHED' and t.visibility = 'PUBLIC'
  )
);

-- Exposition Data API et privilèges SQL explicites.
grant usage on schema public to anon;
grant select on
  public.departments,
  public.domains,
  public.content_items,
  public.content_department_links,
  public.content_domain_links,
  public.atlas_nodes,
  public.atlas_edges
to anon;

-- Aucun droit d'écriture n'est accordé à anon.
revoke insert, update, delete, truncate, references, trigger on
  public.departments,
  public.domains,
  public.content_items,
  public.content_department_links,
  public.content_domain_links,
  public.atlas_nodes,
  public.atlas_edges
from anon;

commit;
