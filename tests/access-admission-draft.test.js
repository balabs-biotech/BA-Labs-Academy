import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");

test("learner admission data is separated from editorial memberships", () => {
  assert.match(sql, /create table public\.academy_learner_entitlements/);
  assert.doesNotMatch(sql, /insert into public\.academy_memberships/i);
  assert.match(sql, /user_id uuid primary key references auth\.users\(id\)/);
});

test("application and audit data are protected by RLS and not publicly readable", () => {
  for (const table of ["academy_access_applications", "academy_access_codes", "academy_learner_entitlements", "academy_access_events"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(sql, /revoke all on table[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /Academy admins can read access applications/);
  assert.match(sql, /Learners can read their own entitlement/);
  assert.doesNotMatch(sql, /grant select on table public\.academy_access_codes/i);
});

test("only a digest is stored and only one code can be issued per application", () => {
  assert.match(sql, /code_hash text not null unique check \(code_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.match(sql, /one_issued_per_application[\s\S]*where status = 'ISSUED'/);
  assert.doesNotMatch(sql, /code_plaintext|plain_text_code/i);
});

test("redemption requires a confirmed matching email and active approved application", () => {
  assert.match(sql, /v_email_confirmed_at is null/);
  assert.match(sql, /v_application_email <> v_email/);
  assert.match(sql, /a\.status = 'APPROVED'/);
  assert.match(sql, /c\.expires_at > now\(\)/);
});

test("redemption is an authenticated atomic transaction with single-use code consumption", () => {
  assert.match(sql, /create or replace function public\.academy_redeem_access_code/);
  assert.match(sql, /security definer[\s\S]*set search_path = ''/i);
  assert.match(sql, /for update of c/);
  assert.match(sql, /set status = 'REDEEMED', redeemed_at = now\(\), redeemed_by = v_user_id/);
  assert.match(sql, /revoke all on function public\.academy_redeem_access_code\(text\) from public, anon/);
  assert.match(sql, /grant execute on function public\.academy_redeem_access_code\(text\) to authenticated/);
});

test("approved applications can be re-applied for after review while pending duplicates are blocked", () => {
  assert.match(sql, /one_open_per_email[\\s\\S]*where status in \\('SUBMITTED','UNDER_REVIEW','APPROVED'\\)/);
});

test("replayed redemption preserves the actual entitlement state", () => {
  assert.match(sql, /v_existing_entitlement_status text/);
  assert.match(sql, /return jsonb_build_object\\('status', v_existing_entitlement_status\\)/);
  assert.match(sql, /check \\(\\(status = 'REVOKED'\\) = \\(revoked_at is not null\\)\\)/);
});

test("successful redemption closes the approved application to prevent duplicate admissions", () => {
  assert.match(sql, /set status = 'ENROLLED', updated_at = now\(\)/);
  assert.match(sql, /'WITHDRAWN','ENROLLED'/);
});
