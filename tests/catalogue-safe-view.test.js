import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/data.js", import.meta.url), "utf8");

test("public catalogue reads the safe metadata view first", () => {
  assert.match(source, /readTable\("academy_content_catalog"/);
  assert.match(source, /id,business_id,slug,title,summary,resource_type,language_code,learning_level,visibility,version_label,published_at/);
  assert.doesNotMatch(source, /destination_url/);
});

test("fallback remains strictly PUBLIC until the safe view exists", () => {
  const helper = source.split("async function readPublicContentCatalog()")[1].split("\n}\n")[0];
  assert.match(helper, /readTable\("content_items"/);
  assert.match(helper, /visibility: "eq\.PUBLIC"/);
  assert.match(helper, /status: "eq\.PUBLISHED"/);
  assert.match(helper, /editorial_status: "eq\.PUBLISHED"/);
});
