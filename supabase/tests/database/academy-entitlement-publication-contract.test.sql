begin;

select plan(3);

select lives_ok(
  $$
    insert into public.content_items
      (business_id, slug, title, resource_type, editorial_status, status, visibility, published_at)
    values
      ('TEST-RESTRICTED-001', 'test-restricted-001', 'Restricted test content',
       'LESSON', 'PUBLISHED', 'PUBLISHED', 'RESTRICTED', now())
  $$,
  'published restricted content is accepted for entitlement-gated delivery'
);

select lives_ok(
  $$
    insert into public.content_items
      (business_id, slug, title, resource_type, editorial_status, status, visibility, published_at)
    values
      ('TEST-DISCOVERABLE-001', 'test-discoverable-001', 'Discoverable test content',
       'LESSON', 'PUBLISHED', 'PUBLISHED', 'DISCOVERABLE', now())
  $$,
  'published discoverable content is accepted'
);

select throws_ok(
  $$
    insert into public.content_items
      (business_id, slug, title, resource_type, editorial_status, status, visibility, published_at)
    values
      ('TEST-INVALID-001', 'test-invalid-001', 'Invalid publication state',
       'LESSON', 'DRAFT', 'PUBLISHED', 'RESTRICTED', now())
  $$,
  '23514',
  'new row for relation "content_items" violates check constraint "content_items_publication_visibility_check"',
  'publication still requires editorial_status PUBLISHED'
);

select * from finish();
rollback;
