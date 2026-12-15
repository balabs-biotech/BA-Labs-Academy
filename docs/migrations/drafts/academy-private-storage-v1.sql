-- DRAFT ONLY — NOT AN ACTIVE SUPABASE MIGRATION.
-- Dedicated private bucket and object-read policy for Academy premium assets.
-- No bucket or Storage policy is created until this file is reviewed and
-- explicitly applied in an isolated test project first.
--
-- Prerequisite:
-- docs/migrations/drafts/academy-entitlement-content-protection-v1.sql
-- has been reviewed/applied in the same isolated test database.
--
-- Object key convention:
--   <content_items.id>/<asset_code>/<version>/<filename>
-- Example:
--   8f...uuid/MYC-PDF-01/v1/guide.pdf
--
-- Upload, replacement and deletion are service_role-only in this first tranche.
-- Learners can read objects only when a matching asset metadata row exists and
-- their active entitlement grants access to its parent content.

begin;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'academy-private-assets',
  'academy-private-assets',
  false,
  52428800,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm'
  ]
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.academy_can_download_asset(p_asset_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.academy_content_assets a
    where a.id = p_asset_id
      and a.delivery_type = 'SUPABASE_STORAGE'
      and a.storage_bucket = 'academy-private-assets'
      and a.storage_path is not null
      and a.storage_path like a.content_id::text || '/%'
      and private.academy_user_has_content_access(a.content_id)
  );
$function$;

revoke all on function public.academy_can_download_asset(uuid)
  from public, anon, authenticated;
grant execute on function public.academy_can_download_asset(uuid)
  to authenticated;

drop policy if exists "Academy entitled private asset object read"
  on storage.objects;

create policy "Academy entitled private asset object read"
on storage.objects for select to authenticated
using (
  bucket_id = 'academy-private-assets'
  and exists (
    select 1
    from public.academy_content_assets a
    where a.delivery_type = 'SUPABASE_STORAGE'
      and a.storage_bucket = storage.objects.bucket_id
      and a.storage_path = storage.objects.name
      and a.storage_path like a.content_id::text || '/%'
      and private.academy_user_has_content_access(a.content_id)
  )
);

-- No anon policy, public bucket, or browser upload policy is created.
-- The Edge Function checks the caller JWT using academy_can_download_asset,
-- then signs only the server-fetched object path for 60 seconds.
-- Existing signed URLs remain usable until expiry; revocation is therefore
-- bounded by this 60-second TTL, not instantaneous.

commit;
