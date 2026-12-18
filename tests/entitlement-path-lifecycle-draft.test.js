import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-entitlement-path-lifecycle-v1.sql", import.meta.url), "utf8");

test("draft remains outside the active Supabase migration directory", () => {
  assert.match(sql, /DRAFT ONLY/);
  assert.match(sql, /apply only after the entitlement-content-protection draft/);
});

test("path enrollment removes direct learner update rights", () => {
  assert.match(sql, /drop policy if exists "Members can enroll in public paths"/);
  assert.match(sql, /drop policy if exists "Members can update their own path enrollments"/);
  assert.match(sql, /drop policy if exists "Members can update their own public or entitled path enrollment"/);
  assert.match(sql, /revoke update on table public\.academy_path_enrollments from authenticated/i);
  assert.doesNotMatch(sql, /create policy[\s\S]{0,120}Members can update their own public or entitled path enrollments/i);
});

test("path enrollment insert requires caller ownership and a public or entitled published path", () => {
  assert.match(sql, /Members can enroll in public or entitled paths/);
  assert.match(sql, /user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /private\.academy_user_has_path_access\(p\.id\)/);
  assert.doesNotMatch(sql, /for update to authenticated/i);
});

test("path progress requires active enrollment, path entitlement and content entitlement", () => {
  assert.match(sql, /academy_record_path_item_progress/);
  assert.match(sql, /e\.enrollment_status = 'ACTIVE'/);
  assert.match(sql, /private\.academy_user_has_path_access\(p\.id\)/);
  assert.match(sql, /private\.academy_user_has_content_access\(c\.id\)/);
  assert.match(sql, /Path item prerequisites are not completed/);
  assert.match(sql, /grant execute on function public\.academy_record_path_item_progress\(uuid, boolean\)\s+to authenticated/i);
});

test("certificate issuance is entitlement-aware and preserves completion validation", () => {
  assert.match(sql, /academy_issue_path_certificate/);
  assert.match(sql, /private\.academy_user_has_path_access\(p\.id\)/);
  assert.match(sql, /Required learning steps remain incomplete/);
  assert.match(sql, /Required assessment results are missing or below threshold/);
  assert.match(sql, /v_unauthorized_content/);
  assert.match(sql, /private\.academy_user_has_content_access\(c\.id\)/);
  assert.match(sql, /v_unauthorized_assessments/);
  assert.match(sql, /private\.academy_user_has_assessment_access\(a\.id\)/);
  assert.match(sql, /Current access to one or more required learning resources is missing/);
  assert.match(sql, /Current access to one or more required assessments is missing/);
  assert.match(sql, /CERTIFICATE_ISSUED/);
  assert.match(sql, /'CERTIFICATE'/);
  assert.match(sql, /grant execute on function public\.academy_issue_path_certificate\(uuid\)\s+to authenticated/i);
});

test("revoked certificates cannot be silently reactivated", () => {
  assert.match(sql, /revoked certificate for this pathway version requires administrative review/i);
  assert.match(sql, /on conflict \(user_id, path_id, path_version\) do nothing/i);
  assert.doesNotMatch(sql, /do update set revoked_at = null/i);
});
