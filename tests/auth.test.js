import test from "node:test";
import assert from "node:assert/strict";
import { calculateExpiry, normalizeAuthError } from "../src/core/auth.js";

test("session expiry uses seconds and an injectable clock", () => {
  assert.equal(calculateExpiry(3600, 1_000_000), 4600);
});

test("session expiry clamps invalid durations to zero", () => {
  assert.equal(calculateExpiry(-10, 1_000_000), 1000);
  assert.equal(calculateExpiry("invalid", 1_000_000), 1000);
});

test("auth errors prefer the provider message", () => {
  assert.equal(normalizeAuthError({ msg: "Compte non confirmé" }), "Compte non confirmé");
  assert.equal(normalizeAuthError({ error_description: "Identifiants invalides" }), "Identifiants invalides");
});

test("auth errors have a stable fallback", () => {
  assert.equal(normalizeAuthError({}), "Échec de l’authentification.");
});

test("learner signup sends the configured confirmation redirect and does not assume an immediate session", async () => {
  const auth = await import("../src/core/auth.js");
  assert.equal(typeof auth.signUpWithPassword, "function");
  const originalWindow = globalThis.window;
  globalThis.window = { location: { origin: "https://balabs-biotech.github.io" } };
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = String(url);
    requestOptions = options;
    return new Response(JSON.stringify({ user: { id: "learner-user-id", email: "learner@example.test" } }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const redirectTo = "https://balabs-biotech.github.io/BA-Labs-Academy/#/activation";
    const result = await auth.signUpWithPassword(" learner@example.test ", "long-password-123", redirectTo);
    assert.equal(new URL(requestUrl).searchParams.get("redirect_to"), redirectTo);
    assert.equal(requestOptions.method, "POST");
    assert.deepEqual(JSON.parse(requestOptions.body), {
      email: "learner@example.test",
      password: "long-password-123"
    });
    assert.equal(result.session, null);
    assert.equal(result.user.id, "learner-user-id");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
