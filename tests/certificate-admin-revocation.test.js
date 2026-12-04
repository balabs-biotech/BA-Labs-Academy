import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration=await readFile(
 new URL("../supabase/migrations/20261204113000_academy_certificate_admin_revocation_v1.sql",import.meta.url),
 "utf8"
);

test("certificate revocation is restricted to active owners and admins",()=>{
 assert.match(migration,/academy_assert_role\(array\['OWNER','ADMIN'\]\)/i);
 assert.match(migration,/revoke all on function public\.academy_revoke_certificate\(uuid,text\) from public,anon/i);
 assert.match(migration,/grant execute on function public\.academy_revoke_certificate\(uuid,text\) to authenticated/i);
});

test("certificate revocation is reasoned, locked, idempotent and audited",()=>{
 assert.match(migration,/length\(trim\(coalesce\(p_reason,''\)\)\)<10/i);
 assert.match(migration,/length\(trim\(coalesce\(p_reason,''\)\)\)>500/i);
 assert.match(migration,/for update/i);
 assert.match(migration,/if v_certificate\.revoked_at is not null then\s*return false/i);
 assert.match(migration,/set revoked_at=now\(\)/i);
 assert.match(migration,/CERTIFICATE_REVOKED/);
 assert.match(migration,/insert into public\.academy_editorial_events/i);
 assert.doesNotMatch(migration,/set revoked_at\s*=\s*null/i);
});
