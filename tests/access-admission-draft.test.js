import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");

test("learner admission data is separate from editorial membership roles", () => {
  assert.ok(sql.includes("create table public.academy_learner_entitlements"));
  assert.doesNotMatch(sql, /insert into public\.academy_memberships/i);
  assert.ok(sql.includes("user_id uuid primary key references auth.users(id)"));
});

test("all admission tables enable RLS and privileged tables are not publicly readable", () => {
  for (const table of [
    "academy_access_applications",
    "academy_access_codes",
    "academy_learner_entitlements",
    "academy_access_events",
    "academy_access_submission_rate_limits"
  ]) {
    assert.ok(sql.includes("alter table public." + table + " enable row level security"));
  }
  assert.match(sql, /revoke all on table[\s\S]*from public, anon, authenticated/i);
  assert.ok(sql.includes("Academy admins can read access applications"));
  assert.ok(sql.includes("Learners can read their own entitlement"));
  assert.doesNotMatch(sql, /grant select on table public\.academy_access_codes/i);
});

test("only HMAC digests are stored and only one code may be issued per application", () => {
  assert.ok(sql.includes("code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$')"));
  assert.ok(sql.includes("on public.academy_access_codes(application_id)"));
  assert.ok(sql.includes("where status = 'ISSUED'"));
  assert.doesNotMatch(sql, /code_plaintext|plain_text_code/i);
});

test("public application intake validates and does not disclose duplicate addresses", () => {
  assert.ok(sql.includes("academy_submit_access_application"));
  assert.ok(sql.includes("when unique_violation then"));
  assert.ok(sql.includes("return jsonb_build_object('accepted', true)"));
  assert.ok(sql.includes("auth.jwt() ->> 'role'"));
});

test("rate limiting is atomic, persistent, HMAC-keyed and service-role-only", () => {
  assert.ok(sql.includes("create table public.academy_access_submission_rate_limits"));
  assert.ok(sql.includes("on conflict (ip_hash) do update"));
  assert.ok(sql.includes("grant execute on function public.academy_consume_access_submission_rate_limit(text,integer,integer)\n  to service_role;"));
});

test("application decisions are Owner/Admin-only and require a non-empty approved scope", () => {
  assert.ok(sql.includes("public.academy_is_owner_or_admin()"));
  assert.ok(sql.includes("v_old_status not in ('SUBMITTED','UNDER_REVIEW')"));
  assert.ok(sql.includes("decision_note = case"));
  assert.ok(sql.includes("p_new_status in ('APPROVED','REJECTED')"));
  assert.ok(sql.includes("A non-empty approved access scope is required"));
});

test("code registration is service-role-only and checks the verified admin identity", () => {
  assert.ok(sql.includes("p_actor_user_id uuid"));
  assert.ok(sql.includes("m.user_id = p_actor_user_id"));
  assert.ok(sql.includes("m.membership_status = 'ACTIVE'"));
  assert.ok(sql.includes("m.role in ('OWNER','ADMIN')"));
  assert.ok(sql.includes("p_code_hash !~ '^[0-9a-f]{64}$'"));
  assert.ok(sql.includes("p_expires_at <= now()"));
  assert.ok(sql.includes("p_actor_user_id, 'CODE_ISSUED'"));
  assert.ok(sql.includes("grant execute on function public.academy_register_access_code(uuid,uuid,text,timestamptz)\n  to service_role;"));
});

test("access code revocation is Owner/Admin-only and audited", () => {
  assert.ok(sql.includes("create or replace function public.academy_revoke_access_code"));
  assert.ok(sql.includes("where id = p_code_id and status = 'ISSUED'"));
  assert.ok(sql.includes("set status = 'REVOKED', revoked_at = now()"));
  assert.ok(sql.includes("v_actor, 'CODE_REVOKED'"));
  assert.ok(sql.includes("grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated"));
});

test("redemption requires a confirmed matching email and an approved unexpired code", () => {
  assert.ok(sql.includes("v_email_confirmed_at is null"));
  assert.ok(sql.includes("v_application_email <> v_email"));
  assert.ok(sql.includes("a.status = 'APPROVED'"));
  assert.ok(sql.includes("c.expires_at > now()"));
  assert.ok(sql.includes("v_approved_scope is null"));
});

test("redemption is authenticated, atomic, single-use and grants only approved scope", () => {
  assert.ok(sql.includes("create or replace function public.academy_redeem_access_code"));
  assert.ok(sql.includes("for update of c"));
  assert.ok(sql.includes("set status = 'REDEEMED', redeemed_at = now(), redeemed_by = v_user_id"));
  assert.ok(sql.includes("v_user_id, v_application_id, 'ACTIVE', v_approved_scope"));
  assert.ok(sql.includes("set status = 'ENROLLED', updated_at = now()"));
  assert.ok(sql.includes("grant execute on function public.academy_redeem_access_code(text) to authenticated"));
});

test("replayed redemption returns the real entitlement state and revoked access is terminal", () => {
  assert.ok(sql.includes("v_existing_entitlement_status text"));
  assert.ok(sql.includes("return jsonb_build_object('status', v_existing_entitlement_status)"));
  assert.ok(sql.includes("Revoked entitlements cannot be reactivated"));
  assert.ok(sql.includes("check ((status = 'REVOKED') = (revoked_at is not null))"));
});

test("service-role-only RPCs verify the privileged JWT role in their bodies", () => {
  assert.equal(sql.split("auth.jwt() ->> 'role'").length - 1, 3);
});

test("the SQL draft is one coherent script with unique RPC definitions", () => {
  const definitions = [...sql.matchAll(/create or replace function public\.(academy_[a-z_]+)/g)].map((match) => match[1]);
  assert.equal(definitions.length, 7);
  assert.equal(new Set(definitions).size, 7);
  assert.equal((sql.match(/^commit;$/gm) ?? []).length, 1);
});
