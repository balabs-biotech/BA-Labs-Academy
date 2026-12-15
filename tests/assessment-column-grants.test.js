import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261204103000_academy_assessment_column_grants_v1.sql", import.meta.url),
  "utf8"
);

test("public assessment catalogue grants exclude author identity and internal columns", () => {
  assert.match(migration, /revoke select on table public\.academy_assessments from public, anon, authenticated/i);
  const anonGrant = migration.match(/grant select \(([\s\S]*?)\) on public\.academy_assessments to anon/i)?.[1] || "";
  assert.ok(anonGrant.includes("pass_score"));
  assert.ok(anonGrant.includes("published_at"));
  assert.doesNotMatch(anonGrant, /created_by|created_at|updated_at|visibility|status/i);
});

test("authenticated assessment editorial reads retain required fields without author identity", () => {
  const authGrant = migration.match(/grant select \(([\s\S]*?)\) on public\.academy_assessments to authenticated/i)?.[1] || "";
  for (const field of ["status", "visibility", "updated_at", "version_label"]) assert.ok(authGrant.includes(field));
  assert.doesNotMatch(authGrant, /created_by|created_at/i);
});
