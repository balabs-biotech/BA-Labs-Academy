-- Disposable local-CI fixture only. Never run against a hosted project.
insert into public.academy_access_applications (
  id, full_name, email_normalized, requested_scope, approved_scope, status
) values (
  '90000000-0000-4000-8000-000000000001',
  'Synthetic HTTP Learner',
  'academy-http-fixture@example.invalid',
  'MYC-HTTP-01',
  '{"version":1,"department_codes":[],"learning_path_codes":[],"program_codes":[],"assessment_codes":[],"content_business_ids":["MYC-HTTP-CONTENT-01"]}'::jsonb,
  'APPROVED'
);

insert into public.content_items (
  id, business_id, slug, title, resource_type, language_code,
  editorial_status, status, visibility, published_at
) values (
  '91000000-0000-4000-8000-000000000001',
  'MYC-HTTP-CONTENT-01',
  'myc-http-content-01',
  'Private asset HTTP integration fixture',
  'LESSON', 'fr', 'PUBLISHED', 'PUBLISHED', 'RESTRICTED', now()
);

insert into public.academy_learner_entitlements (
  user_id, application_id, status, access_scope
) values (
  :'learner_id'::uuid,
  '90000000-0000-4000-8000-000000000001',
  'ACTIVE',
  '{"version":1,"department_codes":[],"learning_path_codes":[],"program_codes":[],"assessment_codes":[],"content_business_ids":["MYC-HTTP-CONTENT-01"]}'::jsonb
);

insert into public.academy_content_assets (
  id, content_id, asset_code, asset_kind, delivery_type, title,
  storage_bucket, storage_path, asset_version
) values
(
  '92000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000001',
  'MYC-HTTP-PDF-01', 'DOCUMENT', 'SUPABASE_STORAGE',
  'Private HTTP fixture', 'academy-private-assets',
  '91000000-0000-4000-8000-000000000001/MYC-HTTP-PDF-01/v1/fixture.pdf', 1
),
(
  '92000000-0000-4000-8000-000000000002',
  '91000000-0000-4000-8000-000000000001',
  'MYC-HTTP-MALFORMED-01', 'DOCUMENT', 'SUPABASE_STORAGE',
  'Malformed HTTP fixture', 'academy-private-assets',
  'wrong-content-id/MYC-HTTP-MALFORMED-01/v1/fixture.pdf', 1
);


-- Separate synthetic editor and editable draft for upload integration.
insert into public.academy_memberships (user_id, role, membership_status)
values (:'editor_id'::uuid, 'EDITOR', 'ACTIVE');

insert into public.content_items (
  id, business_id, slug, title, resource_type, language_code,
  editorial_status, status, visibility
) values (
  '94000000-0000-4000-8000-000000000001',
  'MYC-HTTP-UPLOAD-01',
  'myc-http-upload-draft-01',
  'Private asset upload draft fixture',
  'LESSON', 'fr', 'DRAFT', 'DRAFT', 'RESTRICTED'
);
