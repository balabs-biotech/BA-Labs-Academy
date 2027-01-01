import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const issue = await readFile(new URL("../supabase/functions/academy-issue-access-code/index.ts", import.meta.url), "utf8");
const redeem = await readFile(new URL("../supabase/functions/academy-redeem-access-code/index.ts", import.meta.url), "utf8");
const shared = await readFile(new URL("../supabase/functions/_shared/access-code.ts", import.meta.url), "utf8");
const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");
const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");

test("admin code issuance validates the caller with Supabase Auth before using service role", () => {
  assert.ok(shared.includes("/auth/v1/user"));
  assert.ok(issue.includes("getAuthenticatedUser(authorization"));
  assert.ok(issue.includes("p_actor_user_id: String(user.id)"));
  assert.ok(issue.includes("academy_register_access_code"));
  assert.ok(shared.includes("ACADEMY_ALLOWED_ORIGINS"));
  assert.ok(issue.includes("ACCESS_CODE_TTL_HOURS"));
  assert.ok(issue.includes("corsResponse(202, { code, expiresAt }"));
  assert.doesNotMatch(issue, /console\.(log|info|warn|error)\(/);
});

test("access codes are generated cryptographically and HMACed before database storage", () => {
  assert.ok(shared.includes("crypto.getRandomValues"));
  assert.ok(shared.includes('name: "HMAC"'));
  assert.ok(shared.includes('hash: "SHA-256"'));
  assert.ok(shared.includes("toBase64url"));
  assert.ok(issue.includes("hmacHex(code, hmacSecret)"));
  assert.ok(sql.includes("code_hash text not null unique"));
});

test("learner redemption validates a confirmed account and forwards the user JWT", () => {
  assert.ok(shared.includes("/auth/v1/user"));
  assert.ok(shared.includes("email_confirmed_at"));
  assert.ok(redeem.includes("getAuthenticatedUser(authorization"));
  assert.ok(redeem.includes("academy_redeem_access_code"));
  assert.ok(redeem.includes("authorization: authorization"));
  assert.ok(redeem.includes("hmacHex(code, hmacSecret)"));
  assert.equal(redeem.includes('authorization: "Bearer " + serviceRoleKey'), false);
});

test("all admission endpoints handle CORS and use explicit Auth validation", () => {
  for (const name of ["academy-submit-access-application", "academy-issue-access-code", "academy-redeem-access-code"]) {
    const section = config.split("[functions." + name + "]")[1]?.split(/\n\[/)[0] ?? "";
    assert.match(section, /verify_jwt\s*=\s*false/);
  }
  assert.ok(issue.includes('request.method === "OPTIONS"'));
  assert.ok(redeem.includes('request.method === "OPTIONS"'));
  assert.ok(issue.includes("getAuthenticatedUser("));
  assert.ok(redeem.includes("getAuthenticatedUser("));
});

test("code registration and redemption RPC grants match exact signatures", () => {
  assert.ok(sql.includes("grant execute on function public.academy_register_access_code(uuid,uuid,text,timestamptz)\n  to service_role;"));
  assert.ok(sql.includes("grant execute on function public.academy_redeem_access_code(text) to authenticated;"));
});
