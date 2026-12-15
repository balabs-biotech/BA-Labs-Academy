import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-entitlement-content-protection-v1.sql", import.meta.url), "utf8");
const spec = await readFile(new URL("../docs/access/entitlement-content-protection-v1.md", import.meta.url), "utf8");

test("entitlement RLS SQL remains an inactive draft", () => {
  assert.match(sql, /DRAFT ONLY — NOT AN ACTIVE SUPABASE MIGRATION/);
  assert.match(sql, /docs\/migrations\/drafts/);
  assert.doesNotMatch(sql, /supabase db push|apply_migration/i);
});

test("access scope validation is closed, versioned, and fails closed", () => {
  assert.match(sql, /academy_access_scope_is_valid/);
  assert.match(sql, /p_scope->>'version' <> '1'/);
  assert.match(sql, /p_scope - v_allowed/);
  assert.match(sql, /'department_codes'.*'learning_path_codes'/s);
  assert.match(sql, /upper\(v_value\) = 'ALL'/);
  assert.match(sql, /when others then\s+return false/s);
});

test("entitlement resolvers bind access to the authenticated user and active grants", () => {
  for (const fn of [
    "academy_user_has_content_access",
    "academy_user_has_path_access",
    "academy_user_has_program_access",
    "academy_user_has_assessment_access"
  ]) {
    assert.ok(sql.includes(fn), `missing resolver: ${fn}`);
  }
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /e\.status = 'ACTIVE'/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /security definer/i);
});

test("old permissive SELECT policies are removed before replacement", () => {
  assert.match(sql, /drop policy %I on %I\.%I/i);
  assert.match(sql, /cmd = 'SELECT'/);
  assert.match(sql, /cmd = 'ALL'/);
  assert.match(sql, /raise exception 'ALL policy found/);
});

test("public, editorial, and entitlement access paths remain separate", () => {
  assert.match(sql, /Academy content public read/);
  assert.match(sql, /Academy content editorial read/);
  assert.match(sql, /Academy content entitlement read/);
  assert.match(sql, /visibility in \('DISCOVERABLE','RESTRICTED'\)/);
});

test("assessment answer keys are not selectable by browser roles", () => {
  assert.match(sql, /revoke select on public\.academy_assessment_answer_keys from anon, authenticated/i);
  assert.match(sql, /grant select on public\.academy_assessment_answer_keys to service_role/i);
  assert.match(spec, /academy_assessment_answer_keys/);
});

test("asset metadata policies distinguish public external links from entitled storage assets", () => {
  assert.match(sql, /Academy public external assets read/);
  assert.match(sql, /delivery_type = 'EXTERNAL_URL'/);
  assert.match(sql, /Academy entitled storage assets read/);
  assert.match(sql, /delivery_type = 'SUPABASE_STORAGE'/);
  assert.match(sql, /private\.academy_user_has_content_access\(content_id\)/);
  assert.match(spec, /les URLs externes ne doivent pas servir à livrer du premium/i);
});

test("catalogue view exposes only metadata, not destinations or storage paths", () => {
  assert.match(sql, /create or replace view public\.academy_content_catalog/i);
  assert.match(sql, /security_invoker = false/i);
  assert.match(sql, /security_barrier = true/i);
  const view = sql.split("create or replace view public.academy_content_catalog")[1].split("-- FOLLOW-UP REQUIRED")[0];
  assert.match(view, /visibility in \('PUBLIC','DISCOVERABLE'\)/);
  assert.doesNotMatch(view, /destination_url|storage_bucket|storage_path|external_url/i);
  assert.match(spec, /academy_content_catalog/);
});

test("private Storage delivery remains a separate draft, not active", () => {
  assert.match(sql, /private Storage bucket creation/i);
  assert.match(spec, /bucket Supabase Storage privé/);
});

test("competency records and mappings inherit content or assessment access", () => {
  assert.match(sql, /academy_user_has_competency_access/);
  assert.match(sql, /Academy competencies entitlement read/);
  assert.match(sql, /Academy content competencies entitlement read/);
  assert.match(sql, /Academy assessment competencies entitlement read/);
  assert.match(spec, /compétences et leurs liens/);
});

test("anonymous roles cannot read assessment attempts or responses", () => {
  assert.ok(sql.includes("revoke select on public.academy_assessment_attempts from anon;"));
  assert.ok(sql.includes("revoke select on public.academy_assessment_responses from anon;"));
  assert.ok(sql.includes("Academy learner reads own attempts"));
  assert.ok(sql.includes("Academy learner reads submitted own responses"));
  assert.ok(sql.includes("t.status = 'SUBMITTED'"));
});

test("premium assessments can start only after entitlement resolution", () => {
  assert.ok(sql.includes("create or replace function public.academy_start_assessment"));
  assert.ok(sql.includes("a.visibility = 'PUBLIC'"));
  assert.ok(sql.includes("private.academy_user_has_assessment_access(a.id)"));
  assert.ok(sql.includes("Maximum number of attempts reached"));
  assert.ok(spec.includes("réponses ne sont lisibles qu'après soumission"));
});

test("programme classification links inherit the programme entitlement", () => {
  assert.ok(sql.includes("academy_program_departments"));
  assert.ok(sql.includes("academy_program_domains"));
  assert.ok(sql.includes("academy_program_node_competencies"));
  assert.ok(sql.includes("Academy program departments learner read"));
  assert.ok(sql.includes("Academy program domains learner read"));
  assert.ok(sql.includes("Academy program node competencies learner read"));
  assert.ok(spec.includes("academy_program_node_competencies"));
});

test("anonymous SELECT is revoked from learner certificates", () => {
  assert.ok(sql.includes("revoke select on public.academy_certificates from anon;"));
});

test("programme entitlement propagates to path-linked content and competencies", () => {
  assert.ok(sql.includes("join public.academy_program_node_paths pn on pn.learning_path_id = i.path_id"));
  assert.ok(sql.includes("join public.academy_program_node_competencies pc"));
  assert.ok(sql.includes("private.academy_user_has_program_access(p.id)"));
});
