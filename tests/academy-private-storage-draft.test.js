import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-private-storage-v1.sql", import.meta.url), "utf8");
const edge = await readFile(new URL("../supabase/functions/academy-download-content-asset/index.ts", import.meta.url), "utf8");
const spec = await readFile(new URL("../docs/access/entitlement-content-protection-v1.md", import.meta.url), "utf8");
const shared = await readFile(new URL("../supabase/functions/_shared/access-code.ts", import.meta.url), "utf8");

test("private Academy bucket is draft-only and non-public", () => {
  assert.match(sql, /DRAFT ONLY — NOT AN ACTIVE SUPABASE MIGRATION/);
  assert.match(sql, /academy-private-assets/);
  assert.match(sql, /public = false/);
  assert.match(sql, /52428800/);
  assert.doesNotMatch(sql, /public\s*=\s*true/i);
});

test("storage object reads require matching entitled asset metadata", () => {
  assert.match(sql, /academy_can_download_asset/);
  assert.match(sql, /private\.academy_user_has_content_access\(a\.content_id\)/);
  assert.match(sql, /Academy entitled private asset object read/);
  assert.match(sql, /a\.storage_path = storage\.objects\.name/);
  assert.match(sql, /a\.storage_path like a\.content_id::text \|\| '\/%'/);
  assert.match(sql, /on storage\.objects for select to authenticated/i);
  assert.doesNotMatch(sql, /for select to anon/i);
});

test("download Edge Function accepts only asset ID and verifies caller entitlement", () => {
  assert.match(edge, /getAuthenticatedUser/);
  assert.match(edge, /validUuid\(assetId\)/);
  assert.match(edge, /academy_can_download_asset/);
  assert.match(edge, /p_asset_id: assetId/);
  assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(edge, /asset\.storage_bucket !== BUCKET/);
  assert.match(edge, /asset\.storage_path\.startsWith\(asset\.content_id \+ "\/"\)/);
  assert.doesNotMatch(edge, /payload\?\.storage_path|payload\?\.bucket/);
});

test("signed URL lifetime is short and fixed server-side", () => {
  assert.match(edge, /SIGNED_URL_TTL_SECONDS = 60/);
  assert.match(edge, /expiresIn: SIGNED_URL_TTL_SECONDS/);
  assert.match(edge, /corsResponse/);
  assert.match(shared, /"cache-control": "no-store"/);
  assert.match(spec, /60 secondes/);
});

test("premium object uploads remain service-role only in this tranche", () => {
  assert.match(sql, /No anon policy, public bucket, or browser upload policy/);
  assert.match(spec, /service_role/);
});
