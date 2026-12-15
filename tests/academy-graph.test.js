import test from "node:test";
import assert from "node:assert/strict";
import { catalogueMap, catalogueTotals } from "../src/catalogue-map.js";
import { cataloguePathways } from "../src/catalogue-pathways.js";
import { buildAcademyCatalogueGraph } from "../src/features/atlas/adapters/academy-catalogue-graph.js";
import { createAcademySharedAtlas } from "../src/features/atlas/adapters/academy-shared-graph.js";

const build = (relations = []) => buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways, relations);

test("canonical Academy catalogue contains nine scientific roots and ten pathways", () => {
  const graph = build();
  const departments = graph.nodes.filter((node) => node.entity_type === "DEPARTMENT" && node.level === 0);
  const pathways = graph.nodes.filter((node) => node.entity_type === "PATHWAY" && node.level === 0);
  assert.equal(departments.length, 9);
  assert.deepEqual(new Set(departments.map((node) => node.entity_key)),
    new Set(["MYC", "MIC", "BIO", "AGR", "BPR", "BMT", "PHY", "INF", "GEN"]));
  assert.equal(pathways.length, 10);
  assert.equal(graph.stats.sections, catalogueTotals.sections);
  assert.equal(graph.stats.modules, catalogueTotals.modules);
  assert.equal(new Set(graph.nodes.map((node) => node.id)).size, graph.nodes.length);
});

test("the MYC core and eight satellite universes remain one nine-root scientific structure", () => {
  const graph = build();
  const atlas = createAcademySharedAtlas({ graph, seed: "academy-nine-universe-regression" });
  assert.equal(atlas.metrics.coreCount, 1);
  assert.equal(atlas.metrics.rootCount, 9);
  assert.equal(atlas.metrics.universeCount, 8);
  assert.equal(atlas.metrics.sourceCount, 8);
  assert.equal(atlas.metrics.canonicalNodeCount, graph.nodes.length);
  assert.equal(atlas.metrics.renderedNodeCount, graph.nodes.length);
  assert.equal(atlas.byId.get("department:MYC").r, 42);
  assert.equal(graph.nodes.filter((node) => node.level === 0 && node.entity_type === "DEPARTMENT").length, 9);
  assert.ok(atlas.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y)));
});

test("every pathway remains linked to its declared departments", () => {
  const graph = build();
  for (const pathway of cataloguePathways) {
    for (const code of pathway.departmentCodes || [pathway.departmentCode]) {
      assert.ok(graph.edges.some((edge) =>
        edge.relation_type === "APPLIES_TO" &&
        edge.a.entity_key === pathway.code &&
        edge.b.entity_key === code
      ), `Missing ${pathway.code} → ${code} link`);
    }
  }
});

test("canonical hierarchy edges retain parent identity and resolve all endpoints", () => {
  const graph = build();
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const edge of graph.edges) {
    assert.ok(byId.has(edge.a.id), "unknown source endpoint " + edge.a.id);
    assert.ok(byId.has(edge.b.id), "unknown target endpoint " + edge.b.id);
    if (edge.basis === "academy-hierarchy") {
      assert.equal(edge.b.parent, edge.a.id);
      assert.equal(edge.cross, false);
    }
  }
});

test("only verified, evidenced, typed module relations become knowledge edges", () => {
  const relation = {
    source: "module:MYC-01:01",
    target: "module:MIC-03:01",
    type: "METHOD_TRANSFER",
    evidence: "Validated editorial relation",
    status: "verified"
  };
  const graph = build([relation]);
  const edge = graph.edges.find((item) => item.basis === "academy-knowledge-relation");
  assert.ok(edge);
  assert.equal(edge.a.id, relation.source);
  assert.equal(edge.b.id, relation.target);
  assert.equal(edge.relation_type, relation.type);
  assert.equal(edge.evidence, relation.evidence);
  assert.equal(edge.verified, true);
});

test("visual interterritory hyphae never mutate canonical academic relationships", () => {
  const graph = build();
  const canonicalEdgeIds = graph.edges.map((edge) => edge.id);
  const atlas = createAcademySharedAtlas({ graph, seed: "academy-visual-hypha-regression" });
  const bridges = atlas.edges.filter((edge) => edge.interterritory === true);
  assert.equal(bridges.length, 8);
  assert.ok(bridges.every((edge) => edge.visualOnly && edge.anastomosis && edge.cross));
  assert.deepEqual(graph.edges.map((edge) => edge.id), canonicalEdgeIds);
});
