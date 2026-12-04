import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration=await readFile(
 new URL("../supabase/migrations/20261204120000_academy_assessment_start_idempotency_v1.sql",import.meta.url),
 "utf8"
);
const main=await readFile(new URL("../src/main.js",import.meta.url),"utf8");
const data=await readFile(new URL("../src/data.js",import.meta.url),"utf8");

test("starting an assessment resumes a valid in-progress attempt",()=>{
 assert.match(migration,/status='IN_PROGRESS'[\s\S]*order by started_at desc[\s\S]*for update/i);
 assert.match(migration,/if v_assessment\.time_limit_minutes is null[\s\S]*return v_attempt_id/i);
 assert.match(migration,/status='EXPIRED',submitted_at=now\(\)/i);
});

test("attempt limits are checked only after resuming or expiring an active attempt",()=>{
 const active=migration.indexOf("if found then");
 const quota=migration.indexOf("if v_assessment.max_attempts is not null");
 const insert=migration.indexOf("insert into public.academy_assessment_attempts");
 assert.ok(active>=0 && quota>active && insert>quota);
 assert.match(migration,/for update/i);
 assert.match(migration,/revoke all on function public\.academy_start_assessment\(uuid\) from public,anon/i);
});


test("an expired attempt is committed when the attempt quota is exhausted",()=>{
 const expiry=migration.indexOf("set status='EXPIRED',submitted_at=now()");
 const quota=migration.indexOf("if v_assessment.max_attempts is not null");
 const nullReturn=migration.indexOf("return null;",quota);
 const insert=migration.indexOf("insert into public.academy_assessment_attempts");
 assert.ok(expiry>=0 && quota>expiry && nullReturn>quota && insert>nullReturn);
 assert.ok(migration.includes("-- Return NULL instead of raising") && migration.includes("return null;"));
});


test("the assessment start UI handles a quota-exhausted NULL response",()=>{
 assert.match(main,/const attemptId=await startAssessment\(button\.dataset\.assessmentId\);if\(!attemptId\)\{await refresh\(\);return;\}/);
 assert.match(main,/Nombre maximal de tentatives atteint\./);
 assert.match(main,/assessment\.max_attempts && attempts\.length>=assessment\.max_attempts/);
 const refresh=main.indexOf("async function refresh()");
 assert.ok(refresh>=0);
 assert.match(main.slice(refresh,refresh+500),/data = await loadAcademyData\(\);[\s\S]*render\(\);/);
});


test("the RPC client preserves a JSON NULL response from assessment start",()=>{
 const start=data.indexOf("export function startAssessment");
 const wrapper=data.indexOf("async function callEditorialRpc");
 assert.ok(start>=0 && wrapper>=0);
 assert.match(data.slice(start,start+220),/return callEditorialRpc\("academy_start_assessment"/);
 assert.match(data.slice(wrapper,wrapper+900),/return response\.json\(\);/);
});


test("the refreshed learner payload includes only minimal own-attempt fields",()=>{
 const query=data.indexOf('readTable("academy_assessment_attempts"');
 assert.ok(query>=0);
 const block=data.slice(query,query+420);
 assert.match(block,/select: "id,assessment_id,attempt_number,assessment_version,status,score,passed,question_count,correct_count,started_at,submitted_at"/);
 assert.doesNotMatch(block,/user_id|email|answer_key|response_payload/i);
});
