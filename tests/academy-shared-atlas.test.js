import test from "node:test";
import assert from "node:assert/strict";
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
  assert.match(syncScript, /const sourceCommit = "1f9f3b0618ef704e288e72d7e50cd7a9160a73e3"/);
  assert.ok(syncScript.includes("ecosystem-core/explorer-2d-network.js"));
  assert.ok(syncScript.includes("ecosystem-core/explorer-2d-pixi.js"));
});


test("shared renderer exposes the compact root labels actually drawn on the Atlas", async () => {
  const { readFile } = await import("node:fs/promises");
  const renderer = await readFile(new URL("../src/features/atlas/shared/explorer-2d-pixi.js", import.meta.url), "utf8");
  assert.ok(renderer.includes("canvas.dataset.visibleNodeLabels="),
    "the renderer must expose the labels used for the visible root hitboxes");
  assert.ok(renderer.includes("n.data?.shortLabel"),
    "the renderer must prefer Academy's canonical short labels");
  assert.ok(renderer.includes("coreRoot?Math.PI"),
    "the MYCOLOGIE core label must anchor to the left of the central nucleus");
});


test("committed shared engine matches the pinned Petri-sphere and label-rendering contract", async () => {
  const { readFile } = await import("node:fs/promises");
  const network = await readFile(new URL("../src/features/atlas/shared/explorer-2d-network.js", import.meta.url), "utf8");
  const renderer = await readFile(new URL("../src/features/atlas/shared/explorer-2d-pixi.js", import.meta.url), "utf8");
  const syncScript = await readFile(new URL("../scripts/sync-shared-2d-engine.mjs", import.meta.url), "utf8");
  assert.ok(syncScript.includes("1f9f3b0618ef704e288e72d7e50cd7a9160a73e3"));
  assert.ok(network.includes('options.layoutMode === "petri-sphere"'));
  assert.ok(network.includes("const radial = Math.max(24, radialBase);"),
    "the committed layout must use exact generation radii");
  assert.ok(renderer.includes("canvas.dataset.visibleNodeLabels="));
  assert.ok(renderer.includes("n.data?.shortLabel"));
  assert.ok(renderer.includes("coreRoot?Math.PI"));
});
