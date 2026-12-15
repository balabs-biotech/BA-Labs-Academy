import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRegistryReadiness } from "../scripts/registry-readiness.mjs";

test("assigned business IDs are ready for registry import", () => {
  const report = evaluateRegistryReadiness([
    { file: "agr-b01.json", business_id: "AGR-B01", title: "Sols et pédologie" }
  ]);
  assert.deepEqual(report.ready.map(x => x.business_id), ["AGR-B01"]);
  assert.equal(report.pending.length, 0);
});

test("provisional editorial references remain blocked without business IDs", () => {
  const report = evaluateRegistryReadiness([
    { file: "mic-r01.json", editorial_ref: "MIC-R01", title: "Croissance microbienne" },
    { file: "myc-r01.json", editorial_ref: "MYC-R01", title: "Biologie du mycélium" }
  ]);
  assert.deepEqual(report.ready, []);
  assert.deepEqual(report.pending.map(x => x.editorial_ref), ["MIC-R01", "MYC-R01"]);
  assert.equal(report.pending[0].reason, "business_id_required");
});

test("duplicate registry identities are reported as errors", () => {
  const report = evaluateRegistryReadiness([
    { file: "a.json", business_id: "AGR-B01" },
    { file: "b.json", business_id: "AGR-B01" }
  ]);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /duplicate business_id AGR-B01/);
});

test("missing identity is an error, not an import candidate", () => {
  const report = evaluateRegistryReadiness([{ file: "orphan.json" }]);
  assert.equal(report.ready.length, 0);
  assert.equal(report.pending.length, 0);
  assert.match(report.errors[0], /missing business_id and editorial_ref/);
});


test("duplicate editorial references are reported as errors", () => {
  const report = evaluateRegistryReadiness([
    { file: "first.json", editorial_ref: "MIC-R01" },
    { file: "second.json", editorial_ref: "MIC-R01" }
  ]);
  assert.equal(report.pending.length, 1);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /duplicate editorial_ref MIC-R01/);
});

test("business ID and editorial reference cannot coexist", () => {
  const report = evaluateRegistryReadiness([
    { file: "mixed.json", business_id: "MIC-B01", editorial_ref: "MIC-R01" }
  ]);
  assert.equal(report.ready.length, 0);
  assert.equal(report.pending.length, 0);
  assert.match(report.errors[0], /business_id and editorial_ref are mutually exclusive/);
});

test("rejects an identity reused across business_id and editorial_ref", () => {
  const report = evaluateRegistryReadiness([
    { file: "assigned.json", business_id: "MYC-R01" },
    { file: "provisional.json", editorial_ref: "MYC-R01" }
  ]);
  assert.equal(report.errors.length, 1);
  assert.match(report.errors[0], /duplicate identity MYC-R01/);
  assert.equal(report.ready.length, 1);
  assert.equal(report.pending.length, 0);
});

import { spawnSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("CLI scans a caller-selected nested content directory instead of fixtures", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "academy-registry-"));
  const contentDir = path.join(tempRoot, "modules");
  const nestedDir = path.join(contentDir, "mycology");
  fs.mkdirSync(nestedDir, { recursive: true });
  fs.writeFileSync(path.join(nestedDir, "myc-b01.json"), JSON.stringify({
    business_id: "MYC-B01",
    title: "Biologie fongique"
  }));

  const scriptPath = fileURLToPath(new URL("../scripts/registry-readiness.mjs", import.meta.url));
  try {
    const result = spawnSync(process.execPath, [scriptPath, "--input-dir", contentDir], {
      encoding: "utf8"
    });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.totals.files_scanned, 1);
    assert.equal(report.totals.ready_for_registry_import, 1);
    assert.equal(report.ready[0].file, "mycology/myc-b01.json");
    assert.equal(report.ready[0].business_id, "MYC-B01");
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("CLI rejects an empty content directory instead of reporting a false clean result", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "academy-registry-empty-"));
  const scriptPath = fileURLToPath(new URL("../scripts/registry-readiness.mjs", import.meta.url));
  try {
    const result = spawnSync(process.execPath, [scriptPath, "--input-dir", tempRoot], {
      encoding: "utf8"
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /No JSON content modules found/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
