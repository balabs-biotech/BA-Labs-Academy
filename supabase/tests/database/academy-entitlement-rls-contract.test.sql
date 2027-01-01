begin;

select plan(36);

-- Synthetic, confirmed Auth identities; all fixtures are transaction-scoped.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('10000000-0000-4000-8000-000000000001','authenticated','authenticated',
   'rls-learner-a@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now(),now()),
  ('10000000-0000-4000-8000-000000000002','authenticated','authenticated',
   'rls-learner-b@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now(),now());

insert into public.academy_access_applications (
  id, full_name, email_normalized, requested_scope, approved_scope, status
) values (
  '20000000-0000-4000-8000-000000000001',
  'Synthetic Learner A', 'rls-learner-a@example.invalid',
  'MYC-RLS-01',
  '{"version":1,"department_codes":[],"learning_path_codes":["MYC-RLS-01"],"program_codes":[],"assessment_codes":[],"content_business_ids":["MYC-RLS-CONTENT-01","MYC-RLS-CONTENT-02"]}'::jsonb,
  'APPROVED'
);

insert into public.academy_learner_entitlements (
  user_id, application_id, status, access_scope
) values (
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'ACTIVE',
  '{"version":1,"department_codes":[],"learning_path_codes":["MYC-RLS-01"],"program_codes":[],"assessment_codes":[],"content_business_ids":["MYC-RLS-CONTENT-01","MYC-RLS-CONTENT-02"]}'::jsonb
);

insert into public.content_items (
  business_id, slug, title, resource_type, language_code,
  editorial_status, status, visibility, published_at
) values (
  'MYC-RLS-CONTENT-01', 'myc-rls-content-01', 'RLS restricted content fixture',
  'LESSON', 'fr', 'PUBLISHED', 'PUBLISHED', 'RESTRICTED', now()
);

insert into public.content_items (
  business_id, slug, title, resource_type, language_code,
  editorial_status, status, visibility, published_at
) values (
  'MYC-RLS-CONTENT-02', 'myc-rls-content-02', 'RLS restricted prerequisite fixture',
  'LESSON', 'fr', 'PUBLISHED', 'PUBLISHED', 'RESTRICTED', now()
);

insert into public.academy_learning_paths (
  id, code, slug, title, status, visibility, published_at
) values (
  '30000000-0000-4000-8000-000000000001',
  'MYC-RLS-01', 'myc-rls-01', 'RLS restricted path fixture',
  'PUBLISHED', 'RESTRICTED', now()
);

insert into public.academy_learning_path_items (
  id, path_id, content_id, sort_order, is_required
)
select
  '40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  id, 1, true
from public.content_items where business_id='MYC-RLS-CONTENT-01';

insert into public.academy_learning_path_items (
  id, path_id, content_id, sort_order, is_required
)
select
  '40000000-0000-4000-8000-000000000002',
  '30000000-0000-4000-8000-000000000001',
  id, 2, true
from public.content_items where business_id='MYC-RLS-CONTENT-02';

insert into public.academy_path_item_prerequisites (
  path_id, item_id, prerequisite_item_id
) values (
  '30000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000001'
);

-- A required assessment is deliberately on version 2.0. The stale attempt
-- below belongs to version 1.0 and must not satisfy this path requirement.
insert into public.academy_assessments (
  id, code, title, status, visibility, published_at, version_label, pass_score
) values (
  '50000000-0000-4000-8000-000000000001',
  'MYC-RLS-ASSESS-01', 'RLS certificate version fixture',
  'PUBLISHED', 'RESTRICTED', now(), '2.0', 70
);

insert into public.academy_path_assessments (
  path_id, assessment_id, sort_order, is_required, minimum_score
) values (
  '30000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001', 1, true, 70
);

-- Private Storage fixture. The SQL drafts are applied to this disposable DB
-- by CI before this contract runs. Upload is simulated as service_role.
insert into public.academy_content_assets (
  id, content_id, asset_code, asset_kind, delivery_type, title,
  storage_bucket, storage_path, asset_version
)
select
  '70000000-0000-4000-8000-000000000001',
  c.id, 'MYC-RLS-PRIVATE-01', 'DOCUMENT', 'SUPABASE_STORAGE',
  'Private storage fixture', 'academy-private-assets',
  c.id::text || '/MYC-RLS-PRIVATE-01/v1/guide.pdf', 1
from public.content_items c
where c.business_id='MYC-RLS-CONTENT-01';

insert into public.academy_content_assets (
  id, content_id, asset_code, asset_kind, delivery_type, title,
  storage_bucket, storage_path, asset_version
)
select
  '70000000-0000-4000-8000-000000000002',
  c.id, 'MYC-RLS-MALFORMED-01', 'DOCUMENT', 'SUPABASE_STORAGE',
  'Malformed path fixture', 'academy-private-assets',
  'other-content-id/MYC-RLS-MALFORMED-01/v1/guide.pdf', 1
from public.content_items c
where c.business_id='MYC-RLS-CONTENT-01';

set local role service_role;
insert into storage.objects (id, bucket_id, name, owner, metadata)
values
  ('80000000-0000-4000-8000-000000000001',
   'academy-private-assets',
   (select storage_path from public.academy_content_assets where id='70000000-0000-4000-8000-000000000001'),
   '10000000-0000-4000-8000-000000000001',
   '{"mimetype":"application/pdf","size":128}'::jsonb),
  ('80000000-0000-4000-8000-000000000002',
   'academy-private-assets',
   (select storage_path from public.academy_content_assets where id='70000000-0000-4000-8000-000000000002'),
   '10000000-0000-4000-8000-000000000001',
   '{"mimetype":"application/pdf","size":128}'::jsonb);
reset role;

select is(
  (select count(*)::integer from storage.buckets
   where id='academy-private-assets' and public=false),
  1,
  'Academy private asset bucket is configured as non-public'
);

-- Anonymous access must fail closed for both protected resources.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);

select is(
  (select count(*)::integer from public.content_items where business_id='MYC-RLS-CONTENT-01'),
  0,
  'anonymous role cannot read restricted content'
);
select is(
  (select count(*)::integer from public.academy_learning_paths where code='MYC-RLS-01'),
  0,
  'anonymous role cannot read restricted pathway'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-PRIVATE-01/v1/guide.pdf'),
  0,
  'anonymous role cannot read private Academy objects'
);

-- Learner A has the exact active scope.
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

select is(
  (select count(*)::integer from public.content_items where business_id='MYC-RLS-CONTENT-01'),
  1,
  'entitled learner A can read the exact scoped content'
);
select is(
  (select count(*)::integer from public.academy_learning_paths where code='MYC-RLS-01'),
  1,
  'entitled learner A can read the exact scoped pathway'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-PRIVATE-01/v1/guide.pdf'),
  1,
  'entitled learner A can read the matching private object'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-MALFORMED-01/v1/guide.pdf'),
  0,
  'entitlement cannot expose an object outside the content-id path prefix'
);

-- Learner A can enroll in the exact restricted path.
select lives_ok(
  $$ insert into public.academy_path_enrollments(user_id, path_id)
     values ('10000000-0000-4000-8000-000000000001',
             '30000000-0000-4000-8000-000000000001') $$,
  'entitled learner A can enroll in the exact restricted pathway'
);

-- Enrollment ownership is not permission to alter server-managed lifecycle state.
select throws_ok(
  $$
  update public.academy_path_enrollments
     set enrollment_status='COMPLETED', completed_at=now()
     where user_id='10000000-0000-4000-8000-000000000001'
       and path_id='30000000-0000-4000-8000-000000000001' $$,
  '42501',
  'permission denied for table academy_path_enrollments',
  'learner A cannot directly change their enrollment status'
);

-- Progress RPC: prerequisite order and monotonic completion.
select throws_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000002', true
     ) $$,
  '23514',
  'Path item prerequisites are not completed',
  'learner A cannot complete a dependent item before its prerequisite'
);

select lives_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000001', false
     ) $$,
  'learner A can start the first authorized path item'
);

select is(
  (select progress_status from public.academy_path_item_progress
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_item_id='40000000-0000-4000-8000-000000000001'),
  'IN_PROGRESS',
  'starting a path item records IN_PROGRESS'
);

select lives_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000001', true
     ) $$,
  'learner A can complete the prerequisite item'
);

select lives_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000002', true
     ) $$,
  'learner A can complete the dependent item after its prerequisite'
);

select is(
  (select progress_status from public.academy_path_item_progress
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_item_id='40000000-0000-4000-8000-000000000002'),
  'COMPLETED',
  'dependent item completion is persisted'
);

select is(
  (select progress_percent::integer from public.academy_path_item_progress
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_item_id='40000000-0000-4000-8000-000000000002'),
  100,
  'completed item records 100 percent workflow progress'
);

-- A successful attempt against an obsolete assessment version is insufficient.
reset role;
insert into public.academy_assessment_attempts (
  id, assessment_id, user_id, attempt_number, assessment_version,
  status, score, passed, question_count, correct_count, submitted_at
) values (
  '60000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  1, '1.0', 'SUBMITTED', 100, true, 1, 1, now()
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

select throws_ok(
  $$ select public.academy_issue_path_certificate(
       '30000000-0000-4000-8000-000000000001'
     ) $$,
  '23514',
  'Required assessment results are missing or below threshold',
  'a passed attempt from an obsolete assessment version cannot satisfy certification'
);

-- A passing attempt on the current published assessment version must succeed.
reset role;
insert into public.academy_assessment_attempts (
  id, assessment_id, user_id, attempt_number, assessment_version,
  status, score, passed, question_count, correct_count, submitted_at
) values (
  '60000000-0000-4000-8000-000000000002',
  '50000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  2, '2.0', 'SUBMITTED', 100, true, 1, 1, now()
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

select lives_ok(
  $$ select public.academy_issue_path_certificate(
       '30000000-0000-4000-8000-000000000001'
     ) $$,
  'a passed attempt on the current assessment version permits certificate issuance'
);

select is(
  (select count(*)::integer from public.academy_certificates
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_id='30000000-0000-4000-8000-000000000001'),
  1,
  'successful current-version assessment issues exactly one certificate'
);

select is(
  (select result_snapshot #>> '{assessment_results,0,best_score}'
   from public.academy_certificates
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_id='30000000-0000-4000-8000-000000000001'),
  '100.00',
  'certificate snapshot records the qualifying current-version score'
);

-- Learner B is authenticated but has no entitlement.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000002"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);

select is(
  (select count(*)::integer from public.academy_assessment_attempts
   where user_id='10000000-0000-4000-8000-000000000001'),
  0,
  'learner B cannot read learner A assessment attempts'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-PRIVATE-01/v1/guide.pdf'),
  0,
  'learner B cannot read learner A private object'
);

select is(
  (select count(*)::integer from public.content_items where business_id='MYC-RLS-CONTENT-01'),
  0,
  'authenticated but unentitled learner B cannot read restricted content'
);
select is(
  (select count(*)::integer from public.academy_learning_paths where code='MYC-RLS-01'),
  0,
  'authenticated but unentitled learner B cannot read restricted pathway'
);

select throws_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000001', true
     ) $$,
  '42501',
  'Active enrollment and published, authorized path item are required',
  'learner B cannot record progress on learner A restricted pathway'
);

select is(
  (select count(*)::integer from public.academy_path_enrollments
   where user_id='10000000-0000-4000-8000-000000000001'
     and path_id='30000000-0000-4000-8000-000000000001'),
  0,
  'learner B cannot read learner A enrollment'
);

select throws_ok(
  $$ insert into public.academy_path_enrollments(user_id, path_id)
     values ('10000000-0000-4000-8000-000000000001',
             '30000000-0000-4000-8000-000000000001') $$,
  '42501',
  'new row violates row-level security policy for table "academy_path_enrollments"',
  'learner B cannot forge an enrollment for learner A'
);

-- Learner B cannot create an enrollment in a restricted path without scope.
select throws_ok(
  $$ insert into public.academy_path_enrollments(user_id, path_id)
     values ('10000000-0000-4000-8000-000000000002',
             '30000000-0000-4000-8000-000000000001') $$,
  '42501',
  'new row violates row-level security policy for table "academy_path_enrollments"',
  'unentitled learner B cannot enroll in the restricted pathway'
);

-- A suspended entitlement must stop authorizing both resources.
reset role;
update public.academy_learner_entitlements
set status='SUSPENDED', updated_at=now()
where user_id='10000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

select is(
  (select count(*)::integer from public.content_items where business_id='MYC-RLS-CONTENT-01'),
  0,
  'suspended entitlement cannot read restricted content'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-PRIVATE-01/v1/guide.pdf'),
  0,
  'suspended entitlement cannot read private Academy objects'
);
select is(
  (select count(*)::integer from public.academy_learning_paths where code='MYC-RLS-01'),
  0,
  'suspended entitlement cannot read restricted pathway'
);

select throws_ok(
  $$
  select public.academy_record_path_item_progress(
       '40000000-0000-4000-8000-000000000001', true
     ) $$,
  '42501',
  'Active enrollment and published, authorized path item are required',
  'suspended entitlement cannot record additional progress'
);

-- Revocation is terminal for authorization.
reset role;
update public.academy_learner_entitlements
set status='REVOKED', updated_at=now()
where user_id='10000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001"}', true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

select is(
  (select count(*)::integer from public.content_items where business_id='MYC-RLS-CONTENT-01'),
  0,
  'revoked entitlement cannot read restricted content'
);
select is(
  (select count(*)::integer from storage.objects
   where bucket_id='academy-private-assets'
     and name like '%/MYC-RLS-PRIVATE-01/v1/guide.pdf'),
  0,
  'revoked entitlement cannot read private Academy objects'
);
select is(
  (select count(*)::integer from public.academy_learning_paths where code='MYC-RLS-01'),
  0,
  'revoked entitlement cannot read restricted pathway'
);

select * from finish();
rollback;
