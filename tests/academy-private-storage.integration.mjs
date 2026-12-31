import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";

const baseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.DB_URL;
const origin = "http://localhost:4173";
const functionUrl = baseUrl + "/functions/v1/academy-download-content-asset";
const password = "Academy-HTTP-Test-" + randomUUID() + "!";

for (const [name, value] of Object.entries({ baseUrl, anonKey, serviceKey, dbUrl })) {
  assert.ok(value, `Missing required local test environment value: ${name}`);
}

async function request(path, options = {}, key = serviceKey) {
  return fetch(baseUrl + path, {
    ...options,
    headers: { apikey: key, ...(options.headers ?? {}) }
  });
}

const created = await request("/auth/v1/admin/users", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer " + serviceKey },
  body: JSON.stringify({
    email: "academy-http-" + randomUUID() + "@example.invalid",
    password,
    email_confirm: true
  })
});
assert.ok([200, 201].includes(created.status), "local Auth admin API creates a confirmed fixture user");
const user = await created.json();
assert.ok(user.id, "Auth returns a user ID");
const editorPassword = "Academy-HTTP-Editor-" + randomUUID() + "!";
const editorCreated = await request("/auth/v1/admin/users", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer " + serviceKey },
  body: JSON.stringify({
    email: "academy-http-editor-" + randomUUID() + "@example.invalid",
    password: editorPassword,
    email_confirm: true
  })
});
assert.ok([200, 201].includes(editorCreated.status), "local Auth creates a confirmed editor fixture");
const editorUser = await editorCreated.json();

execFileSync("psql", [
  dbUrl, "--set", "ON_ERROR_STOP=1", "--set", "learner_id=" + user.id,
  "--set", "editor_id=" + editorUser.id,
  "--file", "tests/fixtures/academy-private-storage-http.sql"
], { stdio: "inherit" });

const uploaded = await request(
  "/storage/v1/object/academy-private-assets/91000000-0000-4000-8000-000000000001/MYC-HTTP-PDF-01/v1/fixture.pdf",
  {
    method: "POST",
    headers: {
      authorization: "Bearer " + serviceKey,
      "content-type": "application/pdf",
      "x-upsert": "false"
    },
    body: Buffer.from("BA Labs private Academy HTTP fixture")
  }
);
assert.ok([200, 201].includes(uploaded.status), "service role uploads a real object to the private bucket");

const signedIn = await request("/auth/v1/token?grant_type=password", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    email: user.email,
    password
  })
}, anonKey);
assert.equal(signedIn.status, 200, "confirmed fixture learner can sign in");
const session = await signedIn.json();
assert.ok(session.access_token, "Auth returns a learner JWT");

async function callFunction(body, token = session.access_token, requestOrigin = origin, method = "POST") {
  const headers = { origin: requestOrigin, apikey: anonKey };
  if (method === "OPTIONS") {
    headers["access-control-request-method"] = "POST";
    headers["access-control-request-headers"] = "authorization, apikey, content-type";
  }
  if (token) headers.authorization = "Bearer " + token;
  else if (token === null) {
    // The local gateway requires a bearer credential even with verify_jwt=false.
    // Send the public anon key as the gateway credential; it is not a learner JWT,
    // so the Edge handler must still reject it as unauthenticated.
    headers.authorization = "Bearer " + anonKey;
  }
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(functionUrl, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

const preflight = await callFunction(undefined, null, origin, "OPTIONS");
const preflightBody = await preflight.clone().text();
// Supabase's local API gateway answers OPTIONS before the Edge handler.
// Its built-in CORS layer returns 200 with wildcard origin; the Edge handler
// independently enforces the exact allowlist on the subsequent actual request.
assert.equal(
  preflight.status,
  200,
  `local gateway completes CORS preflight (status=${preflight.status}, body=${preflightBody}, allow-origin=${preflight.headers.get("access-control-allow-origin") ?? "none"})`
);
assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

// Prove the configured Origin reaches the handler before testing rejection cases.
const allowedOrigin = await callFunction({ asset_id: "not-a-uuid" });
assert.equal(allowedOrigin.status, 400, `configured Origin reaches validation (status=${allowedOrigin.status}, body=${await allowedOrigin.clone().text()})`);

const blockedOrigin = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" }, session.access_token, "https://untrusted.example");
assert.equal(blockedOrigin.status, 403, "untrusted Origin is rejected");

const noToken = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" }, null);
const noTokenBody = await noToken.clone().text();
assert.equal(noToken.status, 401, `missing learner JWT is rejected by the function (status=${noToken.status}, body=${noTokenBody}, server=${noToken.headers.get("server") ?? "none"})`);

const badToken = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" }, "not-a-real-jwt");
assert.equal(badToken.status, 401, "invalid learner JWT is rejected");

const badAssetId = await callFunction({ asset_id: "not-a-uuid" });
assert.equal(badAssetId.status, 400, "malformed asset ID is rejected");

const deniedUnknown = await callFunction({ asset_id: "93000000-0000-4000-8000-000000000001" });
assert.equal(deniedUnknown.status, 403, "unknown asset cannot be authorized");

const deniedMalformedPath = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000002" });
assert.equal(deniedMalformedPath.status, 403, "asset with a path outside its content prefix is denied");

const downloaded = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" });
assert.equal(downloaded.status, 200, "active entitlement receives a signed URL");
const delivery = await downloaded.json();
assert.equal(delivery.expires_in, 60, "signed URL TTL is fixed at 60 seconds");
assert.ok(typeof delivery.signed_url === "string", "function returns a signed URL");
const signedUrl = new URL(delivery.signed_url);
assert.ok(signedUrl.pathname.includes("/object/sign/"), `signed URL targets the Storage signing route (url=${delivery.signed_url})`);
// The Edge Runtime may see Kong by its Docker-internal hostname. Exercise the
// same signed path through the runner-facing local gateway without assuming
// that internal hostname is reachable from the test process.
const storagePath = signedUrl.pathname.startsWith("/object/sign/")
  ? "/storage/v1" + signedUrl.pathname
  : signedUrl.pathname;
const localSignedUrl = new URL(storagePath + signedUrl.search, baseUrl);
const file = await fetch(localSignedUrl, { headers: { apikey: anonKey } });
assert.equal(file.status, 200, "signed URL retrieves the real private object");
assert.equal(await file.text(), "BA Labs private Academy HTTP fixture", "downloaded bytes match uploaded fixture");

const methodDenied = await callFunction(undefined, session.access_token, origin, "GET");
assert.equal(methodDenied.status, 405, "unsupported HTTP method is rejected");

execFileSync("psql", [
  dbUrl, "--set", "ON_ERROR_STOP=1", "--command",
  "update public.academy_learner_entitlements set status='SUSPENDED', updated_at=now() where user_id='" + user.id + "'"
], { stdio: "inherit" });
const suspended = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" });
assert.equal(suspended.status, 403, "suspended entitlement loses download authorization");

execFileSync("psql", [
  dbUrl, "--set", "ON_ERROR_STOP=1", "--command",
  "update public.academy_learner_entitlements set status='REVOKED', updated_at=now() where user_id='" + user.id + "'"
], { stdio: "inherit" });
const revoked = await callFunction({ asset_id: "92000000-0000-4000-8000-000000000001" });
assert.equal(revoked.status, 403, "revoked entitlement loses download authorization");

console.log("Private Storage HTTP integration passed: CORS, Auth, entitlement, signed URL, real object download, suspension and revocation.");
