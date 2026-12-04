import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const data=await readFile(new URL("../src/data.js",import.meta.url),"utf8");
const main=await readFile(new URL("../src/main.js",import.meta.url),"utf8");

test("learner certificate loading excludes the internal result snapshot",()=>{
 const match=data.match(/readTable\("academy_certificates",\s*\{\s*select:\s*"([^"]+)"/);
 assert.ok(match,"Learner certificate query must exist");
 assert.deepEqual(match[1].split(","),["certificate_code","path_id","certificate_title","revoked_at"]);
 assert.doesNotMatch(match[1],/user_id|result_snapshot|email|note/i);
});

test("learner certificate UI uses only the minimized certificate fields",()=>{
 assert.match(main,/certificate\.certificate_title/);
 assert.match(main,/certificate\.certificate_code/);
 assert.match(main,/item\.path_id===path\.id/);
 assert.match(main,/!item\.revoked_at/);
});

test("public certificate verification does not require an authenticated learner session",()=>{
 const publicRpc=data.slice(data.indexOf("async function callPublicRpc"),data.indexOf("export function saveLearningPath"));
 assert.ok(publicRpc.length>0);
 assert.doesNotMatch(publicRpc,/getAccessToken|Connecte-toi/);
 assert.match(data,/export function verifyCertificate\(code\)\s*\{\s*return callPublicRpc\("academy_verify_certificate"/);
});
