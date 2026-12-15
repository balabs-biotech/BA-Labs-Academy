import test from "node:test";
import assert from "node:assert/strict";
import { catalogueMap } from "../src/catalogue-map.js";
import { cataloguePathways } from "../src/catalogue-pathways.js";
import { buildAcademyCatalogueGraph } from "../src/features/atlas/adapters/academy-catalogue-graph.js";
import { createAcademySharedAtlas } from "../src/features/atlas/adapters/academy-shared-graph.js";

const TAU = Math.PI * 2;
const radius = (node) => Math.hypot(node.x, node.y);
const normalize = (angle) => (angle % TAU + TAU) % TAU;

function atlasFixture() {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  return createAcademySharedAtlas({ graph, seed: "petri-sphere-regression" });
}

test("MYCOLOGIE is fixed at the centre and eight universes occupy one evenly spaced first sphere", () => {
  const atlas = atlasFixture();
  const core = atlas.byId.get("department:MYC");
  const universes = atlas.nodes.filter((node) => node.level === 0 && node.id !== core.id);
  assert.equal(core.x, 0);
  assert.equal(core.y, 0);
  assert.equal(universes.length, 8);
  const radii = universes.map(radius);
  assert.ok(radii.every((value) => Math.abs(value - 340) < 1e-8), "all eight universe anchors share the first shell");
  const angles = universes.map((node) => normalize(node.angle)).sort((a, b) => a - b);
  for (let index = 0; index < angles.length; index += 1) {
    const next = angles[(index + 1) % angles.length] + (index === angles.length - 1 ? TAU : 0);
    assert.ok(Math.abs((next - angles[index]) - TAU / 8) < 1e-8, "universe anchors must be evenly spaced");
  }
});

test("every child recursively remains inside its parent's angular territory", () => {
  const atlas = atlasFixture();
  const hierarchicalEdges = atlas.edges.filter((edge) => !edge.cross);
  assert.ok(hierarchicalEdges.length > 300);
  for (const edge of hierarchicalEdges) {
    const parent = edge.a;
    const child = edge.b;
    assert.ok(child.sector, "every child must carry an allocated angular sector");
    assert.ok(child.sector.start >= parent.sector.start - 1e-10);
    assert.ok(child.sector.end <= parent.sector.end + 1e-10);
    assert.ok(child.sector.end > child.sector.start);
    assert.ok(child.angle >= child.sector.start - 1e-10);
    assert.ok(child.angle <= child.sector.end + 1e-10);
  }
});

test("successive generations expand through ordered concentric shells", () => {
  const atlas = atlasFixture();
  for (const edge of atlas.edges.filter((item) => !item.cross)) {
    assert.ok(radius(edge.b) > radius(edge.a), "a child shell must be outside its parent shell");
  }
  const universeRoots = atlas.nodes.filter((node) => node.level === 0 && node.id !== "department:MYC");
  for (const root of universeRoots) {
    const firstGeneration = atlas.nodes.filter((node) => node.rootId === root.id && node.level === 1);
    const secondGeneration = atlas.nodes.filter((node) => node.rootId === root.id && node.level === 2);
    assert.ok(firstGeneration.length > 0);
    assert.ok(secondGeneration.length > 0);
    assert.ok(firstGeneration.every((node) => radius(node) > radius(root)));
    assert.ok(secondGeneration.every((node) => radius(node) > Math.min(...firstGeneration.map(radius))));
  }
});

test("each scientific universe receives local hyphal anastomoses inside its own parent sectors", () => {
  const atlas = atlasFixture();
  const local = atlas.edges.filter((edge) => edge.localAnastomosis === true);
  assert.ok(local.length >= 8);
  const universes = atlas.nodes.filter((node) => node.level === 0 && node.id !== "department:MYC");
  assert.equal(universes.length, 8);
  for (const root of universes) {
    assert.ok(local.some((edge) => edge.a.rootId === root.id),
      root.id + " must contain at least one local hyphal connection");
  }
  for (const edge of local) {
    assert.equal(edge.a.rootId, edge.b.rootId);
    assert.equal(edge.a.parent, edge.b.parent);
    assert.equal(edge.parentId, edge.a.parent);
    assert.ok(edge.visualOnly && edge.anastomosis && edge.cross);
    const parent = atlas.byId.get(edge.parentId);
    assert.ok(parent);
    for (const endpoint of [edge.a, edge.b]) {
      assert.ok(endpoint.sector.start >= parent.sector.start - 1e-10);
      assert.ok(endpoint.sector.end <= parent.sector.end + 1e-10);
    }
    const midpoint = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 };
    const towardParent = { x: parent.x - midpoint.x, y: parent.y - midpoint.y };
    assert.ok(edge.tangentA.x * towardParent.x + edge.tangentA.y * towardParent.y > 0);
    assert.ok(Math.abs(edge.tangentA.x + edge.tangentB.x) < 1e-10);
    assert.ok(Math.abs(edge.tangentA.y + edge.tangentB.y) < 1e-10);
  }
  assert.equal(atlas.metrics.localAnastomoses, local.length);
  assert.equal(atlas.metrics.interterritoryAnastomoses, 8);
});

test("the eight satellite territories connect through a controlled Petri-ring of eight anastomoses", () => {
  const atlas = atlasFixture();
  const bridges = atlas.edges.filter((edge) => edge.interterritory === true);
  assert.equal(bridges.length, 8);
  assert.ok(bridges.every((edge) => edge.visualOnly && edge.anastomosis && edge.cross));
  assert.equal(atlas.metrics.interterritoryAnastomoses, 8);
  const adjacency = new Map([...new Set(bridges.flatMap((edge) => [edge.a.rootId, edge.b.rootId]))].map((id) => [id, new Set()]));
  for (const edge of bridges) {
    adjacency.get(edge.a.rootId).add(edge.b.rootId);
    adjacency.get(edge.b.rootId).add(edge.a.rootId);
  }
  assert.equal(adjacency.size, 8);
  assert.ok([...adjacency.values()].every((neighbors) => neighbors.size === 2), "each universe joins its two neighbors in the ring");
});
