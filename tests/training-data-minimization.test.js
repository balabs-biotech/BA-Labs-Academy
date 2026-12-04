import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261204090000_academy_training_data_minimization_v1.sql", import.meta.url),
  "utf8"
);
const dataSource = await readFile(new URL("../src/data.js", import.meta.url), "utf8");
const mainSource = await readFile(new URL("../src/main.js", import.meta.url), "utf8");

test("training operations blanket editorial policy is removed", () => {
  assert.match(migration, /drop policy if exists "Academy editorial members can read training operations"/);
  assert.match(migration, /Academy owners and admins can read training billing/);
  assert.match(migration, /Academy owners and admins can read training documents/);
  assert.match(migration, /Academy editorial members can read training sessions/);
});

test("attendance workspace rejects missing and unauthorized memberships", () => {
  assert.match(migration, /if v_role is null or v_role not in \('OWNER','ADMIN','EDITOR'\) then/);
  assert.match(migration, /academy_get_training_attendance_workspace\(\)/);
  const editorBranch = migration.split("  else\n    select jsonb_build_object(")[1] || "";
  assert.ok(editorBranch.includes("'participant_name'"));
  assert.ok(!editorBranch.includes("'participant_email'"));
  assert.ok(!editorBranch.includes("'contract_reference'"));
  assert.ok(!editorBranch.includes("'invoice_reference'"));
});

test("reviewers are not authorized to load assessment answer keys", () => {
  assert.match(migration, /m\.role in \('OWNER','ADMIN','EDITOR'\)/);
  assert.match(dataSource, /\["OWNER","ADMIN","EDITOR"\]\.includes\(membership\?\.role\)/);
});

test("editor data loading uses the minimized workspace RPC", () => {
  assert.match(dataSource, /isTrainingManager = \["OWNER", "ADMIN"\]/);
  assert.match(dataSource, /academy_get_training_attendance_workspace/);
  assert.match(dataSource, /else if \(accessToken && isTrainingEditor\)/);
});

test("training console hides participant email from non-managers", () => {
  assert.match(mainSource, /canManage\?escapeHtml\(e\.participant_email\)/);
  assert.match(mainSource, /détails réservés à la direction/);
});
