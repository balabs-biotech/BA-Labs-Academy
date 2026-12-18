import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const programme = await readFile(new URL("../docs/migrations/drafts/academy-programme-privilege-hardening-v1.sql", import.meta.url), "utf8");
const assessment = await readFile(new URL("../docs/migrations/drafts/academy-assessment-competency-privilege-hardening-v1.sql", import.meta.url), "utf8");
const audit = await readFile(new URL("../docs/access/entitlement-residual-table-audit.md", import.meta.url), "utf8");

test("programme privilege hardening remains an inactive draft", () => {
  assert.match(programme, /DRAFT ONLY/);
  assert.match(programme, /begin;[\s\S]*commit;/i);
});

test("programme base tables revoke direct client writes and restore SELECT only", () => {
  for (const table of ["academy_programs", "academy_program_nodes", "academy_program_departments", "academy_program_domains"]) {
    assert.ok(programme.includes(`public.${table}`), `missing table ${table}`);
  }
  assert.match(programme, /revoke all privileges on table[\s\S]*from anon, authenticated/i);
  assert.match(programme, /grant select on table[\s\S]*to anon, authenticated/i);
  assert.match(programme, /has_table_privilege\('anon',[\s\S]*'TRUNCATE'/i);
  assert.match(programme, /has_table_privilege\('authenticated',[\s\S]*'DELETE'/i);
  for (const privilege of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) {
    assert.ok(programme.includes(`'${privilege}'`), `missing programme privilege assertion: ${privilege}`);
  }
});

test("assessment and learner-private objects have least-privilege client grants", () => {
  assert.match(assessment, /revoke all privileges on table[\s\S]*academy_assessment_attempts[\s\S]*from anon, authenticated/i);
  assert.match(assessment, /grant select on table[\s\S]*academy_assessment_attempts[\s\S]*to authenticated/i);
  assert.match(assessment, /revoke all privileges on table public\.academy_certificates from anon, authenticated/i);
  assert.match(assessment, /revoke all privileges on table public\.academy_learner_competency_mastery from anon, authenticated/i);
  assert.match(assessment, /has_table_privilege\('anon',[\s\S]*'TRUNCATE'/i);
  assert.match(assessment, /has_table_privilege\('authenticated',[\s\S]*'TRUNCATE'/i);
  for (const privilege of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) {
    assert.ok(assessment.includes(`'${privilege}'`), `missing assessment privilege assertion: ${privilege}`);
  }
});

test("audit distinguishes the mastery view from base tables and records all residual TRUNCATE grants", () => {
  assert.match(audit, /security-invoker view/i);
  assert.match(audit, /TRUNCATE is not governed by RLS/i);
  for (const table of ["academy_assessment_attempts", "academy_assessment_options", "academy_assessment_questions", "academy_assessment_responses", "academy_assessments", "academy_certificates", "academy_path_assessments"]) {
    assert.ok(audit.includes(table), `missing residual privilege finding: ${table}`);
  }
  assert.match(audit, /academy_member_progress/);
  assert.match(audit, /academy_path_enrollments/);
});
