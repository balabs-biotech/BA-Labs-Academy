-- DRAFT ONLY — NOT AN ACTIVE SUPABASE MIGRATION.
-- Do not copy into supabase/migrations/ or execute against the live project
-- until the admission draft is approved, tested on an isolated database, and reviewed.
--
-- Scope: entitlement resolution and replacement SELECT policies for the core
-- content/path/program/assessment graph, asset metadata, learner attempts,
-- and a safe catalogue metadata projection. Private Storage bucket creation
-- and signed-file delivery are specified in a separate draft.
--
-- Prerequisite: docs/migrations/drafts/academy-learner-admission-v1.sql
-- must have been reviewed and applied in an isolated test database first.
--
-- Important: PostgreSQL combines permissive policies with OR. This draft
-- explicitly removes every existing SELECT policy on the covered tables
-- before recreating the complete SELECT policy set.

begin;

-- The canonical registry originally allowed PUBLISHED rows only when
-- visibility='PUBLIC'. Entitlement-backed DISCOVERABLE/RESTRICTED content
-- would therefore be impossible to publish. Replace that legacy invariant
-- while preserving the requirement that every published item is editorially
-- published and has a publication timestamp.
alter table public.content_items
  drop constraint if exists content_items_check;

-- The canonical migration uses this named constraint, not content_items_check.
alter table public.content_items
  drop constraint if exists content_items_published_visibility_check;

alter table public.content_items
  add constraint content_items_publication_visibility_check
  check (
    (
      status = 'PUBLISHED'
      and editorial_status = 'PUBLISHED'
      and visibility in ('PUBLIC','DISCOVERABLE','RESTRICTED')
      and published_at is not null
    )
    or status <> 'PUBLISHED'
  );

create schema if not exists private;

create or replace function private.academy_access_scope_is_valid(p_scope jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_key text;
  v_field text;
  v_item jsonb;
  v_value text;
  v_allowed constant text[] := array[
    'version','department_codes','learning_path_codes',
    'program_codes','assessment_codes','content_business_ids'
  ];
  v_fields constant text[] := array[
    'department_codes','learning_path_codes','program_codes',
    'assessment_codes','content_business_ids'
  ];
begin
  if p_scope is null or jsonb_typeof(p_scope) <> 'object'
     or p_scope->>'version' <> '1'
     or (p_scope - v_allowed) <> '{}'::jsonb then
    return false;
  end if;

  foreach v_field in array v_fields loop
    if p_scope ? v_field and jsonb_typeof(p_scope->v_field) <> 'array' then
      return false;
    end if;

    if p_scope ? v_field then
      for v_item in select value from jsonb_array_elements(p_scope->v_field) loop
        if jsonb_typeof(v_item) <> 'string' then
          return false;
        end if;
        v_value := v_item #>> '{}';
        if v_value is null or v_value = '' or v_value <> btrim(v_value)
           or char_length(v_value) > 120
           or v_value = '*'
           or upper(v_value) = 'ALL' then
          return false;
        end if;
      end loop;

      if (
        select count(*) <> count(distinct value #>> '{}')
        from jsonb_array_elements(p_scope->v_field)
      ) then
        return false;
      end if;
    end if;
  end loop;

  return true;
exception
  when others then
    return false;
end;
$function$;

-- These SECURITY DEFINER helpers live in a non-exposed schema. They are
-- required to read entitlement rows and traverse protected tables without
-- recursively invoking their RLS policies. They return booleans only.
-- Keep search_path empty and do not expose this schema through the Data API.

create or replace function private.academy_user_has_program_access(p_program_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_code text;
begin
  if v_user_id is null then return false; end if;

  select p.code into v_code
  from public.academy_programs p
  where p.id = p_program_id
    and p.status = 'PUBLISHED'
    and p.visibility in ('DISCOVERABLE','RESTRICTED')
    and p.published_at is not null;

  if v_code is null then return false; end if;

  return exists (
    select 1
    from public.academy_learner_entitlements e
    where e.user_id = v_user_id
      and e.status = 'ACTIVE'
      and private.academy_access_scope_is_valid(e.access_scope)
      and coalesce(e.access_scope->'program_codes','[]'::jsonb)
          @> jsonb_build_array(v_code)
  );
end;
$function$;

create or replace function private.academy_user_has_path_access(p_path_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_code text;
begin
  if v_user_id is null then return false; end if;

  select lp.code into v_code
  from public.academy_learning_paths lp
  where lp.id = p_path_id
    and lp.status = 'PUBLISHED'
    and lp.visibility in ('DISCOVERABLE','RESTRICTED')
    and lp.published_at is not null;

  if v_code is null then return false; end if;

  if exists (
    select 1
    from public.academy_learner_entitlements e
    where e.user_id = v_user_id
      and e.status = 'ACTIVE'
      and private.academy_access_scope_is_valid(e.access_scope)
      and coalesce(e.access_scope->'learning_path_codes','[]'::jsonb)
          @> jsonb_build_array(v_code)
  ) then
    return true;
  end if;

  return exists (
    select 1
    from public.academy_program_node_paths pn
    join public.academy_programs p on p.id = pn.program_id
    join public.academy_learner_entitlements e on e.user_id = v_user_id
    where pn.learning_path_id = p_path_id
      and p.status = 'PUBLISHED'
      and p.visibility in ('DISCOVERABLE','RESTRICTED')
      and p.published_at is not null
      and e.status = 'ACTIVE'
      and private.academy_access_scope_is_valid(e.access_scope)
      and coalesce(e.access_scope->'program_codes','[]'::jsonb)
          @> jsonb_build_array(p.code)
  );
end;
$function$;

create or replace function private.academy_user_has_assessment_access(p_assessment_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_code text;
begin
  if v_user_id is null then return false; end if;

  select a.code into v_code
  from public.academy_assessments a
  where a.id = p_assessment_id
    and a.status = 'PUBLISHED'
    and a.visibility in ('DISCOVERABLE','RESTRICTED')
    and a.published_at is not null;

  if v_code is null then return false; end if;

  if exists (
    select 1
    from public.academy_learner_entitlements e
    where e.user_id = v_user_id
      and e.status = 'ACTIVE'
      and private.academy_access_scope_is_valid(e.access_scope)
      and coalesce(e.access_scope->'assessment_codes','[]'::jsonb)
          @> jsonb_build_array(v_code)
  ) then
    return true;
  end if;

  if exists (
    select 1
    from public.academy_path_assessments pa
    where pa.assessment_id = p_assessment_id
      and private.academy_user_has_path_access(pa.path_id)
  ) then
    return true;
  end if;

  return exists (
    select 1
    from public.academy_program_node_assessments pna
    join public.academy_programs p on p.id = pna.program_id
    where pna.assessment_id = p_assessment_id
      and private.academy_user_has_program_access(p.id)
  );
end;
$function$;

create or replace function private.academy_user_has_content_access(p_content_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_business_id text;
begin
  if v_user_id is null then return false; end if;

  select c.business_id into v_business_id
  from public.content_items c
  where c.id = p_content_id
    and c.status = 'PUBLISHED'
    and c.editorial_status = 'PUBLISHED'
    and c.visibility in ('DISCOVERABLE','RESTRICTED')
    and c.published_at is not null;

  if v_business_id is null then return false; end if;

  return exists (
    select 1
    from public.academy_learner_entitlements e
    where e.user_id = v_user_id
      and e.status = 'ACTIVE'
      and private.academy_access_scope_is_valid(e.access_scope)
      and (
        coalesce(e.access_scope->'content_business_ids','[]'::jsonb)
          @> jsonb_build_array(v_business_id)
        or exists (
          select 1
          from public.content_department_links d
          where d.content_id = p_content_id
            and coalesce(e.access_scope->'department_codes','[]'::jsonb)
                @> jsonb_build_array(d.department_code)
        )
        or exists (
          select 1
          from public.academy_learning_path_items i
          join public.academy_learning_paths lp on lp.id = i.path_id
          where i.content_id = p_content_id
            and lp.status = 'PUBLISHED'
            and lp.visibility in ('DISCOVERABLE','RESTRICTED')
            and lp.published_at is not null
            and coalesce(e.access_scope->'learning_path_codes','[]'::jsonb)
                @> jsonb_build_array(lp.code)
        )
        or exists (
          select 1
          from public.academy_program_node_resources r
          join public.academy_programs p on p.id = r.program_id
          where r.content_id = p_content_id
            and p.status = 'PUBLISHED'
            and p.visibility in ('DISCOVERABLE','RESTRICTED')
            and p.published_at is not null
            and coalesce(e.access_scope->'program_codes','[]'::jsonb)
                @> jsonb_build_array(p.code)
        )
        or exists (
          select 1
          from public.academy_learning_path_items i
          join public.academy_learning_paths lp on lp.id = i.path_id
          join public.academy_program_node_paths pn on pn.learning_path_id = i.path_id
          join public.academy_programs p on p.id = pn.program_id
          where i.content_id = p_content_id
            and lp.status = 'PUBLISHED'
            and lp.visibility in ('DISCOVERABLE','RESTRICTED')
            and lp.published_at is not null
            and p.status = 'PUBLISHED'
            and p.visibility in ('DISCOVERABLE','RESTRICTED')
            and p.published_at is not null
            and coalesce(e.access_scope->'program_codes','[]'::jsonb)
                @> jsonb_build_array(p.code)
        )
      )
  );
end;
$function$;

create or replace function private.academy_user_can_read_path(p_path_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.academy_learning_paths lp
    where lp.id = p_path_id
      and lp.status = 'PUBLISHED'
      and lp.visibility = 'PUBLIC'
      and lp.published_at is not null
  ) or private.academy_user_has_path_access(p_path_id);
$function$;

create or replace function private.academy_user_can_read_program(p_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.academy_programs p
    where p.id = p_program_id
      and p.status = 'PUBLISHED'
      and p.visibility = 'PUBLIC'
      and p.published_at is not null
  ) or private.academy_user_has_program_access(p_program_id);
$function$;

create or replace function private.academy_user_can_read_assessment(p_assessment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.academy_assessments a
    where a.id = p_assessment_id
      and a.status = 'PUBLISHED'
      and a.visibility = 'PUBLIC'
      and a.published_at is not null
  ) or private.academy_user_has_assessment_access(p_assessment_id);
$function$;

create or replace function private.academy_user_has_competency_access(p_competency_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_status text;
  v_visibility text;
begin
  if v_user_id is null then return false; end if;

  select c.status, c.visibility into v_status, v_visibility
  from public.academy_competencies c
  where c.id = p_competency_id;

  if v_status <> 'PUBLISHED'
     or v_visibility not in ('DISCOVERABLE','RESTRICTED') then
    return false;
  end if;

  return exists (
    select 1
    from public.academy_content_competencies cc
    join public.content_items c on c.id = cc.content_id
    where cc.competency_id = p_competency_id
      and (
        (c.status = 'PUBLISHED' and c.editorial_status = 'PUBLISHED'
         and c.visibility = 'PUBLIC' and c.published_at is not null)
        or private.academy_user_has_content_access(c.id)
      )
  ) or exists (
    select 1
    from public.academy_assessment_competencies ac
    join public.academy_assessments a on a.id = ac.assessment_id
    where ac.competency_id = p_competency_id
      and private.academy_user_can_read_assessment(a.id)
  ) or exists (
    select 1
    from public.academy_program_node_competencies pc
    join public.academy_programs p on p.id = pc.program_id
    where pc.competency_id = p_competency_id
      and private.academy_user_has_program_access(p.id)
  );
end;
$function$;

-- Fail closed if a covered table has an ALL policy: it must be reviewed
-- separately rather than silently removed by this SELECT-only draft.
do $block$
declare
  v_table text;
begin
  foreach v_table in array array[
    'content_items','content_department_links','content_domain_links',
    'academy_content_assets','academy_learning_paths','academy_learning_path_items',
    'academy_path_item_prerequisites','academy_programs','academy_program_nodes',
    'academy_program_node_resources','academy_program_node_paths',
    'academy_program_node_assessments','academy_assessments',
    'academy_assessment_questions','academy_assessment_options',
    'academy_path_assessments','academy_competencies',
    'academy_content_competencies','academy_assessment_competencies',
    'academy_assessment_attempts','academy_assessment_responses',
    'academy_program_departments','academy_program_domains',
    'academy_program_node_competencies'
  ] loop
    if exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = v_table
        and cmd = 'ALL'
    ) then
      raise exception 'ALL policy found on %, review before policy replacement', v_table;
    end if;
  end loop;
end;
$block$;

-- Remove all existing SELECT policies on the covered graph so no old
-- permissive policy can OR around the entitlement checks.
do $block$
declare
  v_policy record;
begin
  for v_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and cmd = 'SELECT'
      and tablename = any(array[
        'content_items','content_department_links','content_domain_links',
        'academy_content_assets','academy_learning_paths','academy_learning_path_items',
        'academy_path_item_prerequisites','academy_programs','academy_program_nodes',
        'academy_program_node_resources','academy_program_node_paths',
        'academy_program_node_assessments','academy_assessments',
        'academy_assessment_questions','academy_assessment_options',
        'academy_path_assessments','academy_competencies',
        'academy_content_competencies','academy_assessment_competencies',
        'academy_assessment_attempts','academy_assessment_responses',
        'academy_program_departments','academy_program_domains',
        'academy_program_node_competencies'
      ])
  loop
    execute format('drop policy %I on %I.%I',
      v_policy.policyname, v_policy.schemaname, v_policy.tablename);
  end loop;
end;
$block$;

-- Content records: PUBLIC remains public; DISCOVERABLE/RESTRICTED records
-- require an active, exact-scope entitlement. Editorial membership is separate.
create policy "Academy content public read"
on public.content_items for select to anon, authenticated
using (
  status = 'PUBLISHED'
  and editorial_status = 'PUBLISHED'
  and visibility = 'PUBLIC'
  and published_at is not null
);

create policy "Academy content editorial read"
on public.content_items for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy content entitlement read"
on public.content_items for select to authenticated
using (
  status = 'PUBLISHED'
  and editorial_status = 'PUBLISHED'
  and visibility in ('DISCOVERABLE','RESTRICTED')
  and published_at is not null
  and private.academy_user_has_content_access(id)
);

-- Department/domain links inherit the parent content's access decision.
create policy "Academy department links public read"
on public.content_department_links for select to anon, authenticated
using (exists (
  select 1 from public.content_items c
  where c.id = content_department_links.content_id
    and c.status = 'PUBLISHED'
    and c.editorial_status = 'PUBLISHED'
    and c.visibility = 'PUBLIC'
    and c.published_at is not null
));

create policy "Academy department links editorial read"
on public.content_department_links for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy department links entitlement read"
on public.content_department_links for select to authenticated
using (private.academy_user_has_content_access(content_id));

create policy "Academy domain links public read"
on public.content_domain_links for select to anon, authenticated
using (exists (
  select 1 from public.content_items c
  where c.id = content_domain_links.content_id
    and c.status = 'PUBLISHED'
    and c.editorial_status = 'PUBLISHED'
    and c.visibility = 'PUBLIC'
    and c.published_at is not null
));

create policy "Academy domain links editorial read"
on public.content_domain_links for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy domain links entitlement read"
on public.content_domain_links for select to authenticated
using (private.academy_user_has_content_access(content_id));

-- Asset metadata: public external links are visible only for PUBLIC content.
-- Paid assets must use SUPABASE_STORAGE and a private bucket delivered through
-- an entitlement-checking Edge Function; an external URL cannot be revoked
-- after it has been copied or shared.
create policy "Academy assets editorial read"
on public.academy_content_assets for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy public external assets read"
on public.academy_content_assets for select to anon, authenticated
using (
  delivery_type = 'EXTERNAL_URL'
  and exists (
    select 1 from public.content_items c
    where c.id = academy_content_assets.content_id
      and c.status = 'PUBLISHED'
      and c.editorial_status = 'PUBLISHED'
      and c.visibility = 'PUBLIC'
      and c.published_at is not null
  )
);

create policy "Academy entitled storage assets read"
on public.academy_content_assets for select to authenticated
using (
  delivery_type = 'SUPABASE_STORAGE'
  and private.academy_user_has_content_access(content_id)
);

-- Learning paths.
create policy "Academy paths public read"
on public.academy_learning_paths for select to anon, authenticated
using (status = 'PUBLISHED' and visibility = 'PUBLIC' and published_at is not null);

create policy "Academy paths editorial read"
on public.academy_learning_paths for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy paths entitlement read"
on public.academy_learning_paths for select to authenticated
using (private.academy_user_has_path_access(id));

create policy "Academy path items editorial read"
on public.academy_learning_path_items for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy path items public read"
on public.academy_learning_path_items for select to anon, authenticated
using (
  private.academy_user_can_read_path(path_id)
  and exists (
    select 1 from public.content_items c
    where c.id = academy_learning_path_items.content_id
      and c.status = 'PUBLISHED'
      and c.editorial_status = 'PUBLISHED'
      and c.visibility = 'PUBLIC'
      and c.published_at is not null
  )
);

create policy "Academy path items entitlement read"
on public.academy_learning_path_items for select to authenticated
using (
  private.academy_user_can_read_path(path_id)
  and (
    exists (
      select 1 from public.content_items c
      where c.id = academy_learning_path_items.content_id
        and c.status = 'PUBLISHED'
        and c.editorial_status = 'PUBLISHED'
        and c.visibility = 'PUBLIC'
        and c.published_at is not null
    )
    or private.academy_user_has_content_access(content_id)
  )
);

create policy "Academy path prerequisites editorial read"
on public.academy_path_item_prerequisites for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy path prerequisites learner read"
on public.academy_path_item_prerequisites for select to anon, authenticated
using (private.academy_user_can_read_path(path_id));

-- Programmes and their graph.
create policy "Academy programs public read"
on public.academy_programs for select to anon, authenticated
using (status = 'PUBLISHED' and visibility = 'PUBLIC' and published_at is not null);

create policy "Academy programs editorial read"
on public.academy_programs for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy programs entitlement read"
on public.academy_programs for select to authenticated
using (private.academy_user_has_program_access(id));

create policy "Academy program nodes editorial read"
on public.academy_program_nodes for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program nodes learner read"
on public.academy_program_nodes for select to anon, authenticated
using (private.academy_user_can_read_program(program_id));

create policy "Academy program resources editorial read"
on public.academy_program_node_resources for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program resources learner read"
on public.academy_program_node_resources for select to anon, authenticated
using (
  private.academy_user_can_read_program(program_id)
  and (
    exists (
      select 1 from public.content_items c
      where c.id = academy_program_node_resources.content_id
        and c.status = 'PUBLISHED'
        and c.editorial_status = 'PUBLISHED'
        and c.visibility = 'PUBLIC'
        and c.published_at is not null
    )
    or private.academy_user_has_content_access(content_id)
  )
);

create policy "Academy program paths editorial read"
on public.academy_program_node_paths for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program paths learner read"
on public.academy_program_node_paths for select to anon, authenticated
using (
  private.academy_user_can_read_program(program_id)
  and private.academy_user_can_read_path(learning_path_id)
);

create policy "Academy program assessments editorial read"
on public.academy_program_node_assessments for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program assessments learner read"
on public.academy_program_node_assessments for select to anon, authenticated
using (
  private.academy_user_can_read_program(program_id)
  and private.academy_user_can_read_assessment(assessment_id)
);

create policy "Academy program departments editorial read"
on public.academy_program_departments for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program departments learner read"
on public.academy_program_departments for select to anon, authenticated
using (private.academy_user_can_read_program(program_id));

create policy "Academy program domains editorial read"
on public.academy_program_domains for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program domains learner read"
on public.academy_program_domains for select to anon, authenticated
using (private.academy_user_can_read_program(program_id));

create policy "Academy program node competencies editorial read"
on public.academy_program_node_competencies for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy program node competencies learner read"
on public.academy_program_node_competencies for select to anon, authenticated
using (
  private.academy_user_can_read_program(program_id)
  and (
    exists (
      select 1 from public.academy_competencies c
      where c.id = academy_program_node_competencies.competency_id
        and c.status = 'PUBLISHED'
        and c.visibility = 'PUBLIC'
    )
    or private.academy_user_has_competency_access(competency_id)
  )
);

-- Assessments: public assessment records remain public; other published
-- assessments require direct, path, or programme entitlement.
create policy "Academy assessments public read"
on public.academy_assessments for select to anon, authenticated
using (status = 'PUBLISHED' and visibility = 'PUBLIC' and published_at is not null);

create policy "Academy assessments editorial read"
on public.academy_assessments for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy assessments entitlement read"
on public.academy_assessments for select to authenticated
using (private.academy_user_has_assessment_access(id));

create policy "Academy assessment questions editorial read"
on public.academy_assessment_questions for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy assessment questions learner read"
on public.academy_assessment_questions for select to anon, authenticated
using (private.academy_user_can_read_assessment(assessment_id));

create policy "Academy assessment options editorial read"
on public.academy_assessment_options for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy assessment options learner read"
on public.academy_assessment_options for select to anon, authenticated
using (exists (
  select 1
  from public.academy_assessment_questions q
  where q.id = academy_assessment_options.question_id
    and private.academy_user_can_read_assessment(q.assessment_id)
));

create policy "Academy path assessments editorial read"
on public.academy_path_assessments for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy path assessments learner read"
on public.academy_path_assessments for select to anon, authenticated
using (
  private.academy_user_can_read_path(path_id)
  and private.academy_user_can_read_assessment(assessment_id)
);

-- Competency maps inherit access from the public or entitled resources
-- they describe; competency visibility alone must not leak restricted maps.
create policy "Academy competencies public read"
on public.academy_competencies for select to anon, authenticated
using (status = 'PUBLISHED' and visibility = 'PUBLIC');

create policy "Academy competencies editorial read"
on public.academy_competencies for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy competencies entitlement read"
on public.academy_competencies for select to authenticated
using (
  status = 'PUBLISHED'
  and visibility in ('DISCOVERABLE','RESTRICTED')
  and private.academy_user_has_competency_access(id)
);

create policy "Academy content competency editorial read"
on public.academy_content_competencies for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy content competencies public read"
on public.academy_content_competencies for select to anon, authenticated
using (
  exists (
    select 1 from public.content_items c
    where c.id = academy_content_competencies.content_id
      and c.status = 'PUBLISHED'
      and c.editorial_status = 'PUBLISHED'
      and c.visibility = 'PUBLIC'
      and c.published_at is not null
  )
  and exists (
    select 1 from public.academy_competencies skill
    where skill.id = academy_content_competencies.competency_id
      and skill.status = 'PUBLISHED'
      and skill.visibility = 'PUBLIC'
  )
);

create policy "Academy content competencies entitlement read"
on public.academy_content_competencies for select to authenticated
using (
  (
    exists (
      select 1 from public.content_items c
      where c.id = academy_content_competencies.content_id
        and c.status = 'PUBLISHED'
        and c.editorial_status = 'PUBLISHED'
        and c.visibility = 'PUBLIC'
        and c.published_at is not null
    )
    or private.academy_user_has_content_access(content_id)
  )
  and (
    exists (
      select 1 from public.academy_competencies skill
      where skill.id = academy_content_competencies.competency_id
        and skill.status = 'PUBLISHED'
        and skill.visibility = 'PUBLIC'
    )
    or private.academy_user_has_competency_access(competency_id)
  )
);

create policy "Academy assessment competency editorial read"
on public.academy_assessment_competencies for select to authenticated
using (public.academy_is_editorial_member());

create policy "Academy assessment competencies public read"
on public.academy_assessment_competencies for select to anon, authenticated
using (
  exists (
    select 1 from public.academy_assessments a
    where a.id = academy_assessment_competencies.assessment_id
      and a.status = 'PUBLISHED'
      and a.visibility = 'PUBLIC'
      and a.published_at is not null
  )
  and exists (
    select 1 from public.academy_competencies skill
    where skill.id = academy_assessment_competencies.competency_id
      and skill.status = 'PUBLISHED'
      and skill.visibility = 'PUBLIC'
  )
);

create policy "Academy assessment competencies entitlement read"
on public.academy_assessment_competencies for select to authenticated
using (
  private.academy_user_can_read_assessment(assessment_id)
  and (
    exists (
      select 1 from public.academy_competencies skill
      where skill.id = academy_assessment_competencies.competency_id
        and skill.status = 'PUBLISHED'
        and skill.visibility = 'PUBLIC'
    )
    or private.academy_user_has_competency_access(competency_id)
  )
);

-- Permit assessment starts only for PUBLIC assessments or an active
-- entitlement. The previous live function accepted only visibility='PUBLIC'.
create or replace function public.academy_start_assessment(p_assessment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_assessment public.academy_assessments%rowtype;
  v_count integer;
  v_attempt_id uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  select * into v_assessment
  from public.academy_assessments a
  where a.id = p_assessment_id
    and a.status = 'PUBLISHED'
    and (
      a.visibility = 'PUBLIC'
      or private.academy_user_has_assessment_access(a.id)
    )
  for update;

  if not found then
    raise exception 'Published assessment not found or access denied' using errcode='P0002';
  end if;

  select count(*) into v_count
  from public.academy_assessment_attempts t
  where t.assessment_id = p_assessment_id
    and t.user_id = v_user;

  if v_assessment.max_attempts is not null
     and v_count >= v_assessment.max_attempts then
    raise exception 'Maximum number of attempts reached' using errcode='42501';
  end if;

  insert into public.academy_assessment_attempts(
    assessment_id,user_id,attempt_number,assessment_version
  )
  values(
    p_assessment_id,v_user,v_count+1,v_assessment.version_label
  )
  returning id into v_attempt_id;

  return v_attempt_id;
end;
$function$;

-- Assessment attempts and responses are learner-private.
-- Anonymous SQL SELECT is revoked even though RLS is also enabled.
drop policy if exists "Members can read own assessment attempts"
  on public.academy_assessment_attempts;
create policy "Academy learner reads own attempts"
on public.academy_assessment_attempts for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Members can read own assessment responses"
  on public.academy_assessment_responses;
create policy "Academy learner reads submitted own responses"
on public.academy_assessment_responses for select to authenticated
using (
  exists (
    select 1
    from public.academy_assessment_attempts t
    where t.id = academy_assessment_responses.attempt_id
      and t.user_id = auth.uid()
      and t.status = 'SUBMITTED'
      and t.submitted_at is not null
  )
);

revoke select on public.academy_assessment_attempts from anon;
revoke select on public.academy_assessment_responses from anon;
revoke all on public.academy_certificates from anon;
revoke references, trigger, truncate
  on public.academy_assessment_attempts,
     public.academy_assessment_responses
  from anon, authenticated;

-- Answer keys must never be SELECT-readable by anon or authenticated users.
-- A server-side grading function with tightly scoped privileges is required.
drop policy if exists "Editorial members can read assessment answer keys"
  on public.academy_assessment_answer_keys;
revoke select on public.academy_assessment_answer_keys from anon, authenticated;
grant select on public.academy_assessment_answer_keys to service_role;

-- Internal helpers are callable only for RLS predicate evaluation and return
-- booleans. The private schema must remain absent from exposed API schemas.
grant usage on schema private to anon, authenticated;
revoke all on function private.academy_access_scope_is_valid(jsonb) from public, anon, authenticated;
revoke all on function private.academy_user_has_program_access(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_has_path_access(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_has_assessment_access(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_has_content_access(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_can_read_path(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_can_read_program(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_can_read_assessment(uuid) from public, anon, authenticated;
revoke all on function private.academy_user_has_competency_access(uuid) from public, anon, authenticated;

grant execute on function private.academy_user_has_program_access(uuid) to anon, authenticated;
grant execute on function private.academy_user_has_path_access(uuid) to anon, authenticated;
grant execute on function private.academy_user_has_assessment_access(uuid) to anon, authenticated;
grant execute on function private.academy_user_has_content_access(uuid) to anon, authenticated;
grant execute on function private.academy_user_can_read_path(uuid) to anon, authenticated;
grant execute on function private.academy_user_can_read_program(uuid) to anon, authenticated;
grant execute on function private.academy_user_can_read_assessment(uuid) to anon, authenticated;
grant execute on function private.academy_user_has_competency_access(uuid) to anon, authenticated;


-- Safe catalogue projection. This deliberately uses the trusted view owner
-- (PostgreSQL 17 supports security_invoker=false) to expose only approved
-- metadata from PUBLIC and DISCOVERABLE rows. Do not add destination_url,
-- external_url, storage_bucket, storage_path, or course-body fields here.
create or replace view public.academy_content_catalog
with (security_invoker = false, security_barrier = true)
as
select
  c.id,
  c.business_id,
  c.slug,
  c.title,
  c.summary,
  c.resource_type,
  c.language_code,
  c.learning_level,
  c.visibility,
  c.version_label,
  c.published_at
from public.content_items c
where c.status = 'PUBLISHED'
  and c.editorial_status = 'PUBLISHED'
  and c.visibility in ('PUBLIC','DISCOVERABLE')
  and c.published_at is not null;

revoke all on public.academy_content_catalog from public;
grant select on public.academy_content_catalog to anon, authenticated;

commit;

-- FOLLOW-UP REQUIRED BEFORE THIS DRAFT CAN BE CONSIDERED COMPLETE:
-- 1. Update the public catalogue frontend to query academy_content_catalog
--    instead of querying content_items for DISCOVERABLE metadata.
-- 2. Build a private Storage bucket + Edge delivery contract and test signed URL
--    expiry/revocation. No bucket is created by this draft.
-- 3. Execute pgTAP positive/negative tests on an isolated database only.
-- 4. Confirm the Edge Function only signs SUPABASE_STORAGE objects after a
--    fresh entitlement check; this policy controls metadata rows, not downloads.
