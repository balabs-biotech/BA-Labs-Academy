import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";

const baseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.DB_URL;
const origin = "http://localhost:4173";
for (const [name, value] of Object.entries({ baseUrl, anonKey, serviceKey, dbUrl })) {
  assert.ok(value, `Missing local test environment value: ${name}`);
}

async function request(path, options = {}, key = serviceKey) {
  return fetch(baseUrl + path, {
    ...options,
    headers: { apikey: key, ...(options.headers ?? {}) }
  });
}

async function createConfirmedUser(prefix) {
  const password = "Academy-Upload-Test-" + randomUUID() + "!";
  const email = prefix + randomUUID() + "@example.invalid";
  const created = await request("/auth/v1/admin/users", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + serviceKey },
    body: JSON.stringify({ email, password, email_confirm: true })
  });
  assert.ok([200, 201].includes(created.status), "local Auth creates a confirmed test user");
  const user = await created.json();
  const signedIn = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password })
  }, anonKey);
  assert.equal(signedIn.status, 200, "test user can sign in");
  const session = await signedIn.json();
  return { user, token: session.access_token };
}

const learner = await createConfirmedUser("academy-upload-learner-");
const editor = await createConfirmedUser("academy-upload-editor-");
execFileSync("psql", [
  dbUrl, "--set", "ON_ERROR_STOP=1", "--command",
  "insert into public.academy_memberships(user_id,role,membership_status) values ('" +
    editor.user.id + "'::uuid,'EDITOR','ACTIVE')"
], { stdio: "inherit" });

// The SQL fixture is seeded by the parent HTTP integration before this test.
// The editor membership and draft content are isolated to this disposable DB.
async function upload(token, fields = {}) {
  const form = new FormData();
  form.set("content_id", fields.content_id ?? "94000000-0000-4000-8000-000000000001");
  form.set("asset_code", fields.asset_code ?? "MYC-UPLOAD-PDF-01");
  form.set("asset_kind", fields.asset_kind ?? "DOCUMENT");
  form.set("title", fields.title ?? "Private upload integration fixture");
  form.set("language_code", "fr");
  form.set("file", new Blob(["%PDF-1.4\\n%BA Labs upload fixture\\n%%EOF\\n"], { type: "application/pdf" }), "fixture.pdf");
  return fetch(baseUrl + "/functions/v1/academy-upload-content-asset", {
    method: "POST",
    headers: { origin, apikey: anonKey, authorization: "Bearer " + token },
    body: form
  });
}

const learnerDenied = await upload(learner.token);
assert.equal(learnerDenied.status, 403, "learner without editorial role cannot upload");

const badMetadata = await upload(editor.token, { asset_code: "../escape" });
assert.equal(badMetadata.status, 400, "invalid asset code is rejected before upload");

const uploaded = await upload(editor.token);
const uploadedBody = await uploaded.clone().text();
assert.equal(uploaded.status, 201, `active editor uploads a private asset and saves metadata (status=${uploaded.status}, body=${uploadedBody})`);
const result = await uploaded.json();
assert.equal(result.saved, true);
assert.equal(result.asset_count, 1);
assert.equal(result.file_name, "fixture.pdf");
assert.equal(result.file_size_bytes, Buffer.byteLength("%PDF-1.4\\n%BA Labs upload fixture\\n%%EOF\\n"));

const assets = await request(
  "/rest/v1/academy_content_assets?content_id=eq.94000000-0000-4000-8000-000000000001&asset_code=eq.MYC-UPLOAD-PDF-01&select=id,delivery_type,storage_bucket,storage_path,file_name,file_size_bytes,mime_type&order=asset_version.desc&limit=1"
);
assert.equal(assets.status, 200, "editor can inspect the saved asset metadata");
const rows = await assets.json();
assert.equal(rows.length, 1, "asset metadata row exists");
assert.equal(rows[0].delivery_type, "SUPABASE_STORAGE");
assert.equal(rows[0].storage_bucket, "academy-private-assets");
assert.ok(rows[0].storage_path.startsWith("94000000-0000-4000-8000-000000000001/MYC-UPLOAD-PDF-01/"));
assert.equal(rows[0].file_name, "fixture.pdf");
assert.equal(rows[0].file_size_bytes, Buffer.byteLength("%PDF-1.4\\n%BA Labs upload fixture\\n%%EOF\\n"));

const encodedPath = rows[0].storage_path.split("/").map(encodeURIComponent).join("/");
const downloaded = await request("/storage/v1/object/" + rows[0].storage_bucket + "/" + encodedPath);
assert.equal(downloaded.status, 200, "uploaded object exists in private Storage");
assert.equal(await downloaded.text(), "%PDF-1.4\\n%BA Labs upload fixture\\n%%EOF\\n", "stored object bytes match upload");

console.log("Private Storage upload HTTP integration passed: editor authorization, metadata validation, real private upload and asset metadata.");
