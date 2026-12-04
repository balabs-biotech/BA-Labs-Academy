import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261204100000_academy_public_catalogue_column_grants_v1.sql", import.meta.url),
  "utf8"
);

test("anonymous Academy catalogue access is restricted to public columns", () => {
  assert.match(migration, /revoke select on table[\s\S]*from anon, authenticated/i);
  assert.match(migration, /grant select \([\s\S]*default_duration_days, status\s*\) on public\.academy_training_offerings to anon/i);
  assert.match(migration, /grant select \([\s\S]*registration_closes_at, status\s*\) on public\.academy_training_sessions to anon/i);
  assert.doesNotMatch(migration, /partner_id|agreement_id|default_capacity|created_at|venue_code|capacity/);
});

test("authenticated editorial column access remains explicit and separate", () => {
  assert.match(migration, /grant select \([\s\S]*partner_id, agreement_id,[\s\S]*created_at\s*\) on public\.academy_training_offerings to authenticated/i);
  assert.match(migration, /grant select \([\s\S]*venue_code,[\s\S]*capacity,[\s\S]*created_at\s*\) on public\.academy_training_sessions to authenticated/i);
});
