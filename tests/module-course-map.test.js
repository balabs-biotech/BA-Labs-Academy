import test from "node:test";
import assert from "node:assert/strict";
import { catalogueMap } from "../src/catalogue-map.js";
import { coursesForModule, moduleCourseMap } from "../src/module-course-map.js";

const canonicalModuleCodes = new Set(
  catalogueMap.flatMap((department) =>
    department.sections.flatMap((section) =>
      section.modules.map((_, index) => `${section.code}-${String(index + 1).padStart(2, "0")}`)
    )
  )
);

test("editorial course references are unique", () => {
  const refs = moduleCourseMap.map((course) => course.editorialRef);
  assert.equal(new Set(refs).size, refs.length);
});

test("every course-to-module link targets an existing canonical module", () => {
  for (const course of moduleCourseMap) {
    for (const code of course.moduleCodes) {
      assert.ok(canonicalModuleCodes.has(code), `${course.editorialRef} -> unknown module ${code}`);
    }
  }
});

test("unmapped editorial courses remain explicitly unmapped", () => {
  const unmapped = moduleCourseMap.filter((course) => course.mappingStatus === "UNMAPPED");
  assert.deepEqual(unmapped.map((course) => course.editorialRef), ["MYC-R05"]);
  assert.ok(unmapped.every((course) => course.moduleCodes.length === 0 && course.mappingNote));
});

test("module lookup returns only explicitly linked editorial courses", () => {
  assert.deepEqual(coursesForModule("MYC-02-01").map((course) => course.editorialRef), ["MYC-R01", "MYC-R03"]);
  assert.deepEqual(coursesForModule("MYC-04-01"), []);
});

test("draft course metadata is visible only to active editorial members", async () => {
  const { readFile } = await import("node:fs/promises");
  const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
  assert.match(main, /linkedCourses\.length && hasEditorialAccess\(data\.membership\)/);
});
