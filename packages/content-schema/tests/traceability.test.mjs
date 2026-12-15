import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateTraceability } from "../scripts/validate-traceability.mjs";

const read = name => JSON.parse(fs.readFileSync(new URL("../fixtures/" + name, import.meta.url)));
const agr = read("agr-b01.json");
const fixtures = ["agr-b01.json", "zoo-b01.json", "mic-r01.json", "myc-r01.json"];

test("accepts all four v1.2 pilot modules when every outcome is taught and practiced", () => {
  for (const file of fixtures) assert.deepEqual(validateTraceability(read(file), file), []);
});

test("rejects a learning outcome that is assessed but never taught", () => {
  const doc = structuredClone(agr);
  for (const lesson of doc.lessons) lesson.learning_outcome_ids = lesson.learning_outcome_ids.filter(id => id !== "AGR-B01-LO02");
  assert.match(validateTraceability(doc, "agr-b01.json").join("\n"), /learning outcome not taught AGR-B01-LO02/);
});

test("rejects a learning outcome that is taught but never practiced", () => {
  const doc = structuredClone(agr);
  for (const activity of doc.activities) activity.learning_outcome_ids = activity.learning_outcome_ids.filter(id => id !== "AGR-B01-LO07");
  assert.match(validateTraceability(doc, "agr-b01.json").join("\n"), /learning outcome not practiced AGR-B01-LO07/);
});
