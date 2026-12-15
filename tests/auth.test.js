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

test("confirmed signup redirects restore the session and route the learner to activation", async () => {
  const auth = await import("../src/core/auth.js");
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.sessionStorage;
  const originalCustomEvent = globalThis.CustomEvent;
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, options) { this.type = type; this.detail = options.detail; }
  };
  globalThis.window = {
    location: {
      hash: "#access_token=confirmed-access&refresh_token=confirmed-refresh&expires_in=3600&type=signup",
      pathname: "/BA-Labs-Academy/",
      search: ""
    },
    history: {
      replaceState(_state, _title, url) {
        globalThis.window.location.hash = url.slice(url.indexOf("#"));
      }
    },
    dispatchEvent() {}
  };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/auth/v1/logout?scope=local")) return new Response(null, { status: 204 });
    assert.match(String(url), /\/auth\/v1\/user$/);
    return new Response(JSON.stringify({
      id: "learner-user-id",
      email: "learner@example.test",
      email_confirmed_at: "2026-12-15T00:00:00.000Z"
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
    assert.match(String(url), /\/auth\/v1\/user$/);
    return new Response(JSON.stringify({
      id: "learner-user-id",
      email: "learner@example.test",
      email_confirmed_at: "2026-12-15T00:00:00.000Z"
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const session = await auth.getSession();
    assert.equal(session.access_token, "confirmed-access");
    assert.equal(session.user.id, "learner-user-id");
    assert.equal(globalThis.window.location.hash, "#/activation");
    assert.ok(values.values().next().value.includes("confirmed-refresh"));
    await auth.signOut();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalStorage === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = originalStorage;
    if (originalCustomEvent === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = originalCustomEvent;
  }
});
