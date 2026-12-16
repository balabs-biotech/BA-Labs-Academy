import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const programme = await readFile(new URL("../docs/migrations/drafts/academy-programme-privilege-hardening-v1.sql", import.meta.url), "utf8");
const assessment = await readFile(new URL("../docs/migrations/drafts/academy-assessment-competency-privilege-hardening-v1.sql", import.meta.url), "utf8");

test("privilege hardening SQL remains draft-only and outside active migrations", () => {
  assert.match(programme, /DRAFT ONLY/);
  assert.match(assessment, /DRAFT ONLY/);
  assert.match(programme, /revoke all privileges on table/i);
  assert.match(assessment, /revoke all privileges on table/i);
});

test("programme structure revokes direct client writes while preserving SELECT", () => {
  for (const table of ["academy_programs", "academy_program_nodes", "academy_program_departments", "academy_program_domains"]) {
    assert.match(programme, new RegExp("public\\." + table));
  }
  assert.match(programme, /grant select on table[\\s\\S]*to anon, authenticated/i);
  assert.match(programme, /academy_save_program_draft/);
});

test("programme assertions reject all non-SELECT client privileges", () => {
  for (const privilege of ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"]) {
    assert.ok(programme.includes("'" + privilege + "'"), "missing programme assertion for " + privilege);
  }
});

test("assessment and learner-private tables retain only intended client SELECT grants", () => {
  assert.match(assessment, /grant select on table[\\s\\S]*academy_assessment_options[\\s\\S]*to anon, authenticated/i);
  assert.match(assessment, /grant select on table[\\s\\S]*academy_assessment_responses[\\s\\S]*to authenticated/i);
  assert.match(assessment, /revoke all privileges on table public\\.academy_learner_competency_mastery from anon, authenticated/i);
  assert.match(assessment, /grant select on table public\\.academy_learner_competency_mastery to authenticated/i);
});

test("assessment assertions reject all direct client DML and auxiliary privileges", () => {
  for (const privilege of ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"]) {
    assert.ok(assessment.includes("'" + privilege + "'"), "missing assessment assertion for " + privilege);
  }
});
