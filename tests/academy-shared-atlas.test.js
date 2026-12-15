import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogueMap } from "../src/catalogue-map.js";
import { cataloguePathways } from "../src/catalogue-pathways.js";
import { buildAcademyCatalogueGraph } from "../src/features/atlas/adapters/academy-catalogue-graph.js";
import { createAcademySharedAtlas } from "../src/features/atlas/adapters/academy-shared-graph.js";

test("Academy adapter preserves nine scientific roots: one MYC core and eight satellite universes", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const atlas = createAcademySharedAtlas({ graph });
  assert.equal(atlas.metrics.coreCount, 1);
  assert.equal(atlas.byId.get("department:MYC").r, 42, "MYC keeps its enlarged central-core radius");
  assert.equal(atlas.edges.filter((edge) => edge.academyCoreTrunk).length, 0, "MYC must not create eight artificial radial spokes");
  assert.equal(atlas.metrics.rootCount, 9);
  assert.equal(atlas.metrics.universeCount, 8);
  assert.equal(atlas.metrics.sourceCount, 8);
  assert.equal(new Set(atlas.metrics.sourceIds).size, 8);
  assert.equal(atlas.metrics.canonicalNodeCount, graph.nodes.length);
  assert.equal(atlas.metrics.renderedNodeCount, graph.nodes.length);
});

test("Academy adapter attaches compact labels to all nine scientific roots", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const atlas = createAcademySharedAtlas({ graph });
  const expected = {
    "department:MYC": "MYCOLOGIE", "department:MIC": "MICROBIO", "department:BIO": "PLANTES",
    "department:AGR": "ÉCO", "department:BPR": "PROCÉDÉS", "department:BMT": "MATIÈRES",
    "department:GEN": "INGÉ", "department:INF": "NUMÉRIQUE", "department:PHY": "PHYSIQUE"
  };
  for (const [id, label] of Object.entries(expected)) {
    assert.equal(atlas.byId.get(id)?.data?.shortLabel, label);
  }
});

test("shared Academy geometry is deterministic and retains every canonical identifier", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const first = createAcademySharedAtlas({ graph, seed: "stable-test" });
  const second = createAcademySharedAtlas({ graph, seed: "stable-test" });
  assert.deepEqual(
    first.nodes.map(({ id, x, y }) => [id, x, y]),
    second.nodes.map(({ id, x, y }) => [id, x, y])
  );
  assert.deepEqual(new Set(first.nodes.map((node) => node.id)), new Set(graph.nodes.map((node) => node.id)));
});

test("Academy entry view uses the canonical shared biological renderer without V2 naming", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/features/atlas/atlas-view.js", import.meta.url), "utf8");
  assert.ok(source.includes('mountAcademySharedAtlas'));
  assert.ok(!source.includes('v2') && !source.includes('V2'));
  assert.ok(source.includes('from "./adapters/mount-academy-shared-atlas.js"'));
});


test("Academy universes are joined by seven visual-only interterritory hyphae", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const beforeEdges = graph.edges.map((edge) => edge.id);
  const atlas = createAcademySharedAtlas({ graph, seed: "interterritory-regression" });
  const bridges = atlas.edges.filter((edge) => edge.interterritory === true);
  assert.equal(bridges.length, 8);
  assert.ok(bridges.every((edge) => edge.visualOnly && edge.anastomosis && edge.cross));
  const incoming = new Map(atlas.edges.filter((edge) => !edge.cross).map((edge) => [edge.b.id, edge]));
  for (const edge of bridges) {
    for (const [node, tangent] of [[edge.a, edge.tangentA], [edge.b, edge.tangentB]]) {
      const parent = incoming.get(node.id)?.a;
      assert.ok(parent && tangent, "each bridge endpoint must have an existing parent hypha");
      const dx = node.x - parent.x;
      const dy = node.y - parent.y;
      const length = Math.hypot(dx, dy);
      const alignment = (dx * tangent.x + dy * tangent.y) / length;
      assert.ok(alignment > 0.999, "bridge tangent must follow the terminal hypha");
    }
  }
  assert.equal(atlas.metrics.interterritoryAnastomoses, 8);
  assert.equal(atlas.metrics.interterritoryConnected, true);
  assert.deepEqual(graph.edges.map((edge) => edge.id), beforeEdges,
    "visual hyphae must never mutate canonical pedagogical relations");
  const universeIds = [...new Set(bridges.flatMap((edge) => [edge.a.rootId, edge.b.rootId]))];
  const adjacency = new Map(universeIds.map((id) => [id, new Set()]));
  for (const edge of bridges) {
    adjacency.get(edge.a.rootId).add(edge.b.rootId);
    adjacency.get(edge.b.rootId).add(edge.a.rootId);
  }
  const visited = new Set();
  const queue = [universeIds[0]];
  while (queue.length) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    queue.push(...adjacency.get(id));
  }
  assert.equal(visited.size, 8);
});

test("shared Atlas stylesheet no longer carries the retired SVG renderer", async () => {
  const { readFile } = await import("node:fs/promises");
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  for (const selector of [".atlas-svg", ".atlas-edge", ".atlas-node", ".atlas-panel", ".atlas-toolbar"]) {
    assert.ok(!styles.includes(selector), "retired selector remains: " + selector);
  }
  assert.ok(styles.includes(".atlas-stage"), "shared biological stage styling must remain");
  assert.ok(styles.includes(".atlas-controls"), "shared Atlas controls styling must remain");
});

test("Academy pins the exact merged public shared engine snapshot", async () => {
  const { readFile } = await import("node:fs/promises");
  const syncScript = await readFile(new URL("../scripts/sync-shared-2d-engine.mjs", import.meta.url), "utf8");
  assert.match(syncScript, /const sourceCommit = "3c2c2f4a441d9ac5aeb28d275f65d0eb15a1c948"/);
  assert.ok(syncScript.includes("ecosystem-core/explorer-2d-network.js"));
  assert.ok(syncScript.includes("ecosystem-core/explorer-2d-pixi.js"));
});


test("committed Academy engine contains the pinned Petri-sphere implementation", async () => {
  const { readFile } = await import("node:fs/promises");
  const network = await readFile(new URL("../src/features/atlas/shared/explorer-2d-network.js", import.meta.url), "utf8");
  const adapter = await readFile(new URL("../src/features/atlas/adapters/academy-shared-graph.js", import.meta.url), "utf8");
  assert.ok(adapter.includes('layoutMode: "petri-sphere"'));
  assert.ok(network.includes('options.layoutMode === "petri-sphere"'),
    "the committed shared engine must implement the mode selected by the Academy adapter");
  assert.ok(network.includes("function createPetriSphereLayout"),
    "the committed shared engine must contain the nested Petri-sphere layout");
});


test("Petri-sphere roots and every biological generation lie on exact concentric rings", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const atlas = createAcademySharedAtlas({ graph, seed: "concentric-rings-regression" });
  const center = atlas.byId.get("department:MYC");
  assert.ok(center, "MYCOLOGIE must be the geometric center");
  assert.ok(Math.hypot(center.x, center.y) < 1e-9);

  const universes = atlas.nodes.filter((node) => node.level === 0 && node.id !== center.id);
  const radii = universes.map((node) => Math.hypot(node.x - center.x, node.y - center.y));
  assert.equal(universes.length, 8);
  assert.ok(radii.every((radius) => Math.abs(radius - radii[0]) < 1e-8),
    "all eight universes must have exactly the same center distance");

  const rootAngles = universes.map((node) => Math.atan2(node.y - center.y, node.x - center.x))
    .map((angle) => (angle + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
  const gaps = rootAngles.map((angle, index) => {
    const next = rootAngles[(index + 1) % rootAngles.length] + (index === rootAngles.length - 1 ? Math.PI * 2 : 0);
    return next - angle;
  });
  assert.ok(gaps.every((gap) => Math.abs(gap - Math.PI / 4) < 1e-8),
    "the eight universes must be separated by exact 45-degree intervals");

  const generations = new Map();
  for (const node of atlas.nodes) {
    if (node.level === 0) continue;
    const key = node.rootId + ":" + node.level;
    const radius = Math.hypot(node.x - center.x, node.y - center.y);
    if (!generations.has(key)) generations.set(key, []);
    generations.get(key).push(radius);
  }
  for (const [generation, values] of generations) {
    assert.ok(values.every((radius) => Math.abs(radius - values[0]) < 1e-8),
      "generation " + generation + " must lie on one exact concentric ring");
  }
});

test("Petri-sphere layout is deterministic and visual anastomoses do not alter Notion relations", () => {
  const graph = buildAcademyCatalogueGraph(catalogueMap, [], cataloguePathways);
  const before = graph.edges.map((edge) => edge.id);
  const first = createAcademySharedAtlas({ graph, seed: "petri-determinism" });
  const second = createAcademySharedAtlas({ graph, seed: "petri-determinism" });
  assert.deepEqual(first.nodes.map(({ id, x, y, shell }) => [id, x, y, shell]),
    second.nodes.map(({ id, x, y, shell }) => [id, x, y, shell]));
  assert.deepEqual(graph.edges.map((edge) => edge.id), before);
  assert.ok(first.edges.filter((edge) => edge.interterritory).every((edge) => edge.visualOnly && edge.anastomosis));
});


test("Academy keeps the pinned shared Petri engine and enables sector-local hyphae", () => {
  const network = readFileSync(new URL("../src/features/atlas/shared/explorer-2d-network.js", import.meta.url), "utf8");
  const renderer = readFileSync(new URL("../src/features/atlas/shared/explorer-2d-pixi.js", import.meta.url), "utf8");
  const syncScript = readFileSync(new URL("../scripts/sync-shared-2d-engine.mjs", import.meta.url), "utf8");
  assert.ok(syncScript.includes("3c2c2f4a441d9ac5aeb28d275f65d0eb15a1c948"));
  assert.ok(network.includes('options.layoutMode === "petri-sphere"'));
  assert.ok(network.includes("options.petriLocalAnastomoses === true"));
  assert.ok(network.includes("const radial = Math.max(24, radialBase);"));
  assert.ok(renderer.includes("canvas.dataset.visibleNodeLabels="));
  assert.ok(renderer.includes("n.data?.shortLabel"));
});
