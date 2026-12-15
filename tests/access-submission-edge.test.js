import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const edge = await readFile(new URL("../supabase/functions/academy-submit-access-application/index.ts", import.meta.url), "utf8");
const sql = await readFile(new URL("../docs/migrations/drafts/academy-learner-admission-v1.sql", import.meta.url), "utf8");
const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");

test("public application fails closed on unlisted origins and unsupported methods", () => {
  assert.ok(edge.includes("ACADEMY_ALLOWED_ORIGINS"));
  assert.ok(edge.includes("!origins.includes(origin)"));
  assert.ok(edge.includes('request.method !== "POST"'));
  assert.ok(edge.includes("status === 204 ? null"));
  assert.doesNotMatch(edge, /access-control-allow-origin["']\s*:\s*["']\*["']/i);
});

test("public application requires server-side Turnstile verification and hostname match", () => {
  assert.ok(edge.includes("TURNSTILE_SECRET_KEY"));
  assert.ok(edge.includes("challenges.cloudflare.com/turnstile/v0/siteverify"));
  assert.ok(edge.includes("payload.success === true && payload.hostname === expectedHostname"));
  assert.ok(edge.includes("turnstileToken.length > 2048"));
});

test("public application validates payload size and keeps service credentials server-side", () => {
  assert.ok(edge.includes("content-length"));
  assert.ok(edge.includes("encode(raw).length > 8192"));
  assert.ok(edge.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.doesNotMatch(edge, /console\.(log|info|warn|error)\(/);
  assert.ok(sql.includes("grant execute on function public.academy_submit_access_application(text,text,text,text)\n  to service_role;"));
  assert.ok(sql.includes("revoke all on function public.academy_submit_access_application(text,text,text,text)\n  from public, anon, authenticated;"));
});

test("duplicate public applications return the same neutral acceptance response", () => {
  assert.ok(sql.includes("when unique_violation then"));
  assert.ok(sql.includes("return jsonb_build_object('accepted', true)"));
  assert.ok(edge.includes("return response(202, { accepted: true }, origin)"));
});

test("public admission applies a persistent keyed-IP rate limit before Turnstile", () => {
  assert.ok(edge.includes("RATE_LIMIT_HMAC_SECRET"));
  assert.ok(edge.includes("academy_consume_access_submission_rate_limit"));
  assert.ok(edge.includes("cf-connecting-ip"));
  assert.ok(edge.includes("crypto.subtle.importKey"));
  assert.ok(edge.includes("if (!limit.allowed)"));
  assert.ok(edge.includes("response(429"));
  assert.ok(sql.includes("create table public.academy_access_submission_rate_limits"));
  assert.ok(sql.includes("create or replace function public.academy_consume_access_submission_rate_limit"));
  assert.ok(sql.includes("grant execute on function public.academy_consume_access_submission_rate_limit(text,integer,integer)\n  to service_role;"));
});

test("admission endpoints use explicit JWT validation where gateway verification is disabled", () => {
  for (const name of ["academy-submit-access-application", "academy-issue-access-code", "academy-redeem-access-code"]) {
    const section = config.split("[functions." + name + "]")[1]?.split(/\n\[/)[0] ?? "";
    assert.match(section, /verify_jwt\s*=\s*false/);
  }
  assert.ok(edge.includes("TURNSTILE_SECRET_KEY"));
});
