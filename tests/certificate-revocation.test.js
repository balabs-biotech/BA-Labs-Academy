import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration=await readFile(
 new URL("../supabase/migrations/20261204110000_academy_certificate_revocation_is_terminal_v1.sql",import.meta.url),
 "utf8"
);

test("a learner cannot reactivate a revoked certificate by requesting issuance again",()=>{
 assert.match(migration,/revoked_at is not null[\s\S]*for update/i);
 assert.match(migration,/if v_existing_revoked then[\s\S]*certificate was revoked/i);
 assert.match(migration,/on conflict\(user_id,path_id,path_version\) do nothing/i);
 assert.doesNotMatch(migration,/do update set revoked_at\s*=\s*null/i);
 assert.match(migration,/A revoked certificate cannot be reissued for the same pathway version/i);
});

test("certificate issuance RPC remains authenticated-only",()=>{
 assert.match(migration,/revoke all on function public\.academy_issue_path_certificate\(uuid\) from public,anon/i);
 assert.match(migration,/grant execute on function public\.academy_issue_path_certificate\(uuid\) to authenticated/i);
});
