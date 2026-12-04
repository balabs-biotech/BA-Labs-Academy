import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261204093000_academy_verified_training_email_v1.sql", import.meta.url),
  "utf8"
);
const data = await readFile(new URL("../src/data.js", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");

test("training registration derives its email from a verified authenticated account", () => {
  assert.match(migration, /u\.email_confirmed_at is not null/);
  assert.match(migration, /lower\(u\.email\)/);
  assert.match(migration, /v_auth_email,p_participant_category/);
  assert.match(migration, /drop function if exists public\.academy_enroll_training_session\(uuid,text,text,text\)/);
});

test("registration rejects invalid and null participant categories", () => {
  assert.match(migration, /p_participant_category is null/);
  assert.match(migration, /Invalid participant category/);
});

test("registration revalidates partner approval and agreement state", () => {
  assert.match(migration, /o\.status='ACTIVE'/);
  assert.match(migration, /o\.id=v_session\.offering_id/);
  assert.match(migration, /o\.delivery_regime='PRIVATE_WORKSHOP'/);
  assert.match(migration, /p\.status='ACTIVE'/);
  assert.match(migration, /a\.status='ACTIVE'/);
  assert.match(migration, /p\.approval_valid_until is null/);
  assert.match(migration, /a\.valid_until is null/);
  assert.match(migration, /for share of o,p,a/);
  assert.match(migration, /Training offering, partner approval or agreement is not active and valid/);
});

test("the browser no longer submits a participant email to the registration RPC", () => {
  assert.match(data, /enrollInTrainingSession\(sessionId, participantName, participantCategory/);
  assert.doesNotMatch(data, /p_participant_email:\s*participantEmail/);
  assert.match(main, /!account\.email_confirmed_at/);
  assert.match(main, /enrollInTrainingSession\(form\.dataset\.trainingEnroll,participantName,participantCategory\)/);
});
