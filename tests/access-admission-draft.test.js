import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");

test("learner admission data is separated from editorial memberships", () => {
  assert.ok(sql.includes("create table public.academy_learner_entitlements"));
  assert.ok(sql.includes("create table public.academy_access_submission_rate_limits"));
  assert.doesNotMatch(sql, /insert into public\.academy_memberships/i);
  assert.ok(sql.includes("user_id uuid primary key references auth.users(id)"));
});

test("application and audit data are protected by RLS and not publicly readable", () => {
  for (const table of ["academy_access_applications", "academy_access_codes", "academy_learner_entitlements", "academy_access_events"]) {
    assert.ok(sql.includes(`alter table public.${table} enable row level security`));
  }
  assert.match(sql, /revoke all on table[\s\S]*from public, anon, authenticated/i);
  assert.ok(sql.includes("Academy admins can read access applications"));
  assert.ok(sql.includes("Learners can read their own entitlement"));
  assert.doesNotMatch(sql, /grant select on table public\.academy_access_codes/i);
});

test("only a digest is stored and only one code can be issued per application", () => {
  assert.ok(sql.includes("code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$')"));
  assert.ok(sql.includes("where status = 'ISSUED'"));
  assert.doesNotMatch(sql, /code_plaintext|plain_text_code/i);
});

test("redemption requires a confirmed matching email and approved unexpired code", () => {
  assert.ok(sql.includes("v_email_confirmed_at is null"));
  assert.ok(sql.includes("v_application_email <> v_email"));
  assert.ok(sql.includes("a.status = 'APPROVED'"));
  assert.ok(sql.includes("c.expires_at > now()"));
});

test("redemption is authenticated, atomic and single-use", () => {
  assert.ok(sql.includes("create or replace function public.academy_redeem_access_code"));
  assert.match(sql, /security definer[\s\S]*set search_path = ''/i);
  assert.ok(sql.includes("for update of c"));
  assert.ok(sql.includes("set status = 'REDEEMED', redeemed_at = now(), redeemed_by = v_user_id"));
  assert.ok(sql.includes("revoke all on function public.academy_redeem_access_code(text) from public, anon"));
  assert.ok(sql.includes("grant execute on function public.academy_redeem_access_code(text) to authenticated"));
});

test("an approved application remains unique until its code is redeemed", () => {
  assert.ok(sql.includes("where status in ('SUBMITTED','UNDER_REVIEW','APPROVED')"));
  assert.ok(sql.includes("set status = 'ENROLLED', updated_at = now()"));
});

test("replayed redemption preserves the actual entitlement state", () => {
  assert.ok(sql.includes("v_existing_entitlement_status text"));
  assert.ok(sql.includes("return jsonb_build_object('status', v_existing_entitlement_status)"));
  assert.ok(sql.includes("check ((status = 'REVOKED') = (revoked_at is not null))"));
});

test("the entitlement receives the scope explicitly approved by BA Labs", () => {
  assert.ok(sql.includes("approved_scope jsonb"));
  assert.ok(sql.includes("jsonb_typeof(p_approved_scope) not in ('array','object')"));
  assert.ok(sql.includes("v_approved_scope jsonb"));
  assert.ok(sql.includes("v_user_id, v_application_id, 'ACTIVE', v_approved_scope"));
});

test("application decisions are Owner/Admin-only and use reviewable states", () => {
  assert.ok(sql.includes("public.academy_is_owner_or_admin()"));
  assert.ok(sql.includes("v_old_status not in ('SUBMITTED','UNDER_REVIEW')"));
  assert.ok(sql.includes("decision_note = case"));
  assert.ok(sql.includes("p_new_status in ('APPROVED','REJECTED')"));
});

test("code registration is service-role-only and requires an approved application", () => {
  assert.ok(sql.includes("where a.id = p_application_id and a.status = 'APPROVED'"));
  assert.ok(sql.includes("p_actor_user_id uuid"));
  assert.ok(sql.includes("p_actor_user_id, 'CODE_ISSUED'"));
  assert.ok(sql.includes("p_code_hash !~ '^[0-9a-f]{64}
  assert.ok(sql.includes("revoke all on function public.academy_register_access_code(uuid,uuid,text,timestamptz) from public, anon, authenticated"));
  assert.ok(sql.includes("grant execute on function public.academy_register_access_code(uuid,uuid,text,timestamptz) to service_role"));
});

test("entitlement suspension and revocation are Owner/Admin-only and audited", () => {
  assert.ok(sql.includes("Revoked entitlements cannot be reactivated"));
  assert.ok(sql.includes("ENTITLEMENT_REACTIVATED"));
  assert.ok(sql.includes("ENTITLEMENT_REVOKED"));
});

test("access code revocation is Owner/Admin-only, single-state and audited", () => {
  assert.ok(sql.includes("create or replace function public.academy_revoke_access_code"));
  assert.ok(sql.includes("where id = p_code_id and status = 'ISSUED'"));
  assert.ok(sql.includes("set status = 'REVOKED', revoked_at = now()"));
  assert.ok(sql.includes("v_actor, 'CODE_REVOKED'"));
  assert.ok(sql.includes("grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated"));
});
"));
  assert.ok(sql.includes("p_expires_at <= now()"));
  assert.ok(sql.includes("revoke all on function public.academy_register_access_code(uuid,uuid,text,timestamptz) from public, anon, authenticated"));
  assert.ok(sql.includes("grant execute on function public.academy_register_access_code(uuid,uuid,text,timestamptz) to service_role"));
});

test("entitlement suspension and revocation are Owner/Admin-only and audited", () => {
  assert.ok(sql.includes("Revoked entitlements cannot be reactivated"));
  assert.ok(sql.includes("ENTITLEMENT_REACTIVATED"));
  assert.ok(sql.includes("ENTITLEMENT_REVOKED"));
});

test("access code revocation is Owner/Admin-only, single-state and audited", () => {
  assert.ok(sql.includes("create or replace function public.academy_revoke_access_code"));
  assert.ok(sql.includes("where id = p_code_id and status = 'ISSUED'"));
  assert.ok(sql.includes("set status = 'REVOKED', revoked_at = now()"));
  assert.ok(sql.includes("values (v_application_id,v_actor,'CODE_REVOKED'"));
  assert.ok(sql.includes("grant execute on function public.academy_revoke_access_code(uuid,text) to authenticated"));
});

test("the draft is one coherent script with no duplicated RPC definitions", () => {
  const definitions = [...sql.matchAll(/create or replace function public\.(academy_[a-z_]+)/g)].map((match) => match[1]);
  assert.equal(definitions.length, 7);
  assert.equal(new Set(definitions).size, 7);
  assert.equal((sql.match(/^commit;$/gm) ?? []).length, 1);
});

test("service-role-only RPCs verify the privileged JWT role in their bodies", () => {
  assert.equal((sql.match(/auth\\.jwt\\(\\) ->> 'role'/g) ?? []).length, 3);
  assert.ok(sql.includes("coalesce(auth.jwt() ->> 'role', '') <> 'service_role'"));
});
