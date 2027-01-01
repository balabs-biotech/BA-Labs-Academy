import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const protection = await readFile(new URL("../docs/access/entitlement-content-protection-v1.md", import.meta.url), "utf8");
const admission = await readFile(new URL("../docs/access/admission-access-v1-build-contract.md", import.meta.url), "utf8");
const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");

test("learner entitlement scope is versioned and has no wildcard grant", () => {
  assert.match(protection, /"version": 1/);
  for (const key of ["department_codes", "learning_path_codes", "program_codes", "assessment_codes", "content_business_ids"]) {
    assert.ok(protection.includes(key), `missing scope key: ${key}`);
  }
  assert.match(protection, /no wildcard|sans wildcard/i);
  assert.match(protection, /tableaux absents sont interprétés comme vides/i);
});

test("content and asset delivery are explicitly gated by active entitlements", () => {
  assert.match(protection, /entitlement `ACTIVE`/);
  assert.ok(protection.includes("academy_content_assets"));
  assert.ok(protection.includes("bucket Supabase Storage privé"));
  assert.ok(protection.includes("URL signée de 60 secondes"));
  assert.match(protection, /PostgreSQL combine les policies permissives avec OR/);
});

test("assessment answer keys remain inaccessible to browser roles", () => {
  assert.match(protection, /clés de réponse ne sont jamais lisibles depuis le client/);
  assert.ok(protection.includes("academy_assessment_questions"));
  assert.ok(protection.includes("academy_assessment_options"));
});

test("admission build contract does not claim content protection is implemented", () => {
  assert.ok(admission.includes("entitlement-content-protection-v1.md"));
  assert.match(admission, /ne sont pas encore implémentées|n'est pas encore implémentée/i);
  assert.match(sql, /create table public\.academy_learner_entitlements/);
  assert.match(sql, /create table public\.academy_access_submission_rate_limits/);
});

test("public repository mycology JSON files are explicitly treated as public", async () => {
  const paths = Array.from({ length: 7 }, (_, index) =>
    `content/modules/mycology/MYC-R0${index + 1}.fr.json`
  );
  for (const path of paths) assert.ok(protection.includes(path), `public module path missing from protection audit: ${path}`);
  assert.match(protection, /sept fichiers complets/);
  assert.match(protection, /aucun champ `status`, `visibility`, `access` ou `entitlement`/);
  assert.match(protection, /doivent être considérés comme publics/);
});
