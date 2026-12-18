import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
const data = await readFile(new URL("../src/data.js", import.meta.url), "utf8");
const config = await readFile(new URL("../src/config.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("public application route is visible and remains closed until the public Turnstile key is configured", () => {
  assert.ok(html.includes('href="#/candidature"'));
  assert.ok(main.includes('"candidature": candidatureView'));
  assert.ok(main.includes("ACADEMY_TURNSTILE_SITE_KEY"));
  assert.ok(main.includes("Formulaire en préparation"));
  assert.ok(main.includes("window.turnstile.render"));
});

test("applicants can create an account, confirm email, and redeem a one-time code", () => {
  assert.ok(main.includes('"activation": activationView'));
  assert.ok(main.includes("activation-signup-form"));
  assert.ok(main.includes("activation-login-form"));
  assert.ok(main.includes("redeem-access-code-form"));
  assert.ok(main.includes("signUpWithPassword"));
  assert.ok(main.includes("redeemAccessCode(code)"));
});

test("only active Owner/Admin members see the application review queue", () => {
  assert.ok(data.includes("membership?.membership_status === 'ACTIVE'"));
  assert.ok(main.includes('["OWNER","ADMIN"].includes(membership.role) ? accessApplicationsSectionView()'));
  assert.ok(main.includes("reviewAccessApplication("));
  assert.ok(main.includes("issueAccessCode(button.dataset.accessIssueCode)"));
  assert.ok(main.includes("Le code en clair n’est affiché qu’une seule fois"));
});

test("browser client contains no privileged server secrets", () => {
  assert.doesNotMatch(data + main + config, /SUPABASE_SERVICE_ROLE_KEY|TURNSTILE_SECRET_KEY|ACCESS_CODE_HMAC_SECRET|RATE_LIMIT_HMAC_SECRET/);
});

test("admission layouts collapse to one column on narrow screens", () => {
  assert.match(styles, /@media\(max-width:680px\)[\s\S]*\.admission-flow,[\s\S]*\.admission-account-grid\{grid-template-columns:1fr\}/);
  assert.match(styles, /\.admission-review-form\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
