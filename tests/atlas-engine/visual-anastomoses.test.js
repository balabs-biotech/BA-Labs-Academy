import test from "node:test";
import assert from "node:assert/strict";
import { createAtlasTopology } from "../../src/features/atlas/engine/core/topology.js";
import { createRadialTopology } from "../../src/features/atlas/engine/spatial/radial-topology.js";
import { createRhizomorphicMorphology } from "../../src/features/atlas/engine/biology/morphogenesis.js";
import { createVisualAnastomoses } from "../../src/features/atlas/engine/biology/visual-anastomoses.js";

function fixture() {
  const nodes = [
    { id: "MYC", parent: null },
    { id: "myc-a", parent: "MYC" },
    { id: "BIO", parent: null },
    { id: "bio-a", parent: "BIO" },
    { id: "bio-b", parent: "BIO" },
    { id: "AGR", parent: null },
    { id: "agr-a", parent: "AGR" }
  ];
  const topology = createAtlasTopology({ nodes, edges: [
    { id: "pedagogy-1", sourceId: "bio-a", targetId: "bio-b" }
  ] });
  const radialTopology = createRadialTopology({
    core: { id: "MYC" },
    universes: [
      { id: "BIO", nodeId: "BIO", angle: 0, radius: 120 },
      { id: "AGR", nodeId: "AGR", angle: 0.08, radius: 125 }
    ]
  });
  return { topology, radialTopology };
}

test("anastomoses derive cross-territory links without mutating pedagogy or morphology", () => {
  const { topology, radialTopology } = fixture();
  const morphology = createRhizomorphicMorphology({ topology, radialTopology, branchLength: 90 });
  const edgesBefore = structuredClone(topology.edges);
  const branchesBefore = structuredClone(morphology.branches);
  const result = createVisualAnastomoses(morphology, { maxDistance: 500, maxLinks: 8 });
  assert.ok(result.links.length > 0);
  assert.ok(result.links.every((link) => link.visualOnly && link.relationshipType === "anastomosis"));
  assert.ok(result.links.every((link) => link.territoryIds.length === 2 && link.territoryIds[0] !== link.territoryIds[1]));
  assert.deepEqual(topology.edges, edgesBefore);
  assert.deepEqual(morphology.branches, branchesBefore);
});

test("anastomoses are deterministic, bounded and exclude core-level nodes by default", () => {
  const { topology, radialTopology } = fixture();
  const morphology = createRhizomorphicMorphology({ topology, radialTopology, branchLength: 90 });
  const options = { maxDistance: 500, maxLinks: 3, maxDegree: 1 };
  const first = createVisualAnastomoses(morphology, options);
  const second = createVisualAnastomoses(morphology, options);
  assert.deepEqual(first, second);
  assert.ok(first.links.length <= 3);
  assert.ok(first.links.every((link) => morphology.byId.get(link.sourceId).generation > 1));
  const used = first.links.flatMap((link) => [link.sourceId, link.targetId]);
  assert.equal(new Set(used).size, used.length);
});

test("anastomoses validate limits and handle empty results", () => {
  const { topology, radialTopology } = fixture();
  const morphology = createRhizomorphicMorphology({ topology, radialTopology });
  assert.deepEqual(createVisualAnastomoses(morphology, { maxLinks: 0 }).links, []);
  assert.throws(() => createVisualAnastomoses(morphology, { maxDistance: 0 }), /maxDistance/);
  assert.throws(() => createVisualAnastomoses(morphology, { cellSize: 0.001 }), /excessive neighborhood/);
  assert.throws(() => createVisualAnastomoses(null), /morphology/);
});


test("intra-territory anastomoses create local loops without joining direct parent-child pairs", () => {
  const { topology, radialTopology } = fixture();
  const morphology = createRhizomorphicMorphology({ topology, radialTopology, branchLength: 90 });
  const result = createVisualAnastomoses(morphology, {
    maxDistance: 500, maxLinks: 40, maxDegree: 4, includeSameTerritory: true
  });
  const byId = morphology.byId;
  const localLoops = result.links.filter((link) => link.territoryIds.length === 1);
  assert.ok(localLoops.length > 0, "nearby branches in one territory should form anastomoses");
  assert.ok(result.links.every((link) => {
    const a = byId.get(link.sourceId);
    const b = byId.get(link.targetId);
    return a.parent !== b.id && b.parent !== a.id;
  }), "anastomoses must not duplicate direct hierarchy edges");
  assert.ok(result.links.every((link) => link.territoryIds.length <= 2));
});


test("anastomoses connect every peripheral territory into one mycelial network", () => {
  const territories = new Map(Array.from({ length: 8 }, (_, index) => [
    "zone-" + index, { id: "zone-" + index, nodeId: "zone-" + index }
  ]));
  const nodes = [...territories.keys()].map((territoryId, index) => ({
    id: "hypha-" + index,
    territoryId,
    generation: 2,
    x: Math.cos(index * Math.PI / 4) * 100,
    y: Math.sin(index * Math.PI / 4) * 100
  }));
  const result = createVisualAnastomoses({ nodes, branches: [], territories }, {
    maxDistance: 1000,
    maxLinks: 7,
    maxDegree: 1,
    cellSize: 300
  });
  const adjacency = new Map([...territories.keys()].map((id) => [id, new Set()]));
  for (const link of result.links) {
    const [a, b] = link.territoryIds;
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  }
  const visited = new Set();
  const queue = ["zone-0"];
  while (queue.length) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);
    queue.push(...adjacency.get(current));
  }
  assert.equal(result.links.length, 7, "eight zones need at least seven bridges");
  assert.equal(visited.size, 8, "all peripheral zones must belong to one connected network");
});


test("anastomosis curves leave and enter nodes along existing hyphal tangents", () => {
  const source = { id: "source", x: 0, y: 0, territoryId: "A", generation: 2 };
  const target = { id: "target", x: 120, y: 40, territoryId: "B", generation: 2 };
  const branches = [
    {
      source: { id: "source-parent", x: -40, y: -10 },
      target: source,
      width: 3,
      curve: {
        a: { x: -40, y: -10 }, c1: { x: -25, y: -5 },
        c2: { x: -10, y: -2 }, b: { x: 0, y: 0 }
      }
    },
    {
      source: target,
      target: { id: "target-child", x: 155, y: 48 },
      width: 3,
      curve: {
        a: { x: 120, y: 40 }, c1: { x: 132, y: 44 },
        c2: { x: 145, y: 47 }, b: { x: 155, y: 48 }
      }
    }
  ];
  const result = createVisualAnastomoses({
    nodes: [source, target],
    branches,
    territories: new Map([["A", { id: "A" }], ["B", { id: "B" }]])
  }, { maxDistance: 200, maxLinks: 1, maxDegree: 1, cellSize: 200 });
  const curve = result.links[0].curve;
  const start = { x: curve.c1.x - curve.a.x, y: curve.c1.y - curve.a.y };
  const end = { x: curve.b.x - curve.c2.x, y: curve.b.y - curve.c2.y };
  const dot = (a, b) => (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y));
  assert.ok(dot(start, { x: 10, y: 2 }) > 0.98, "bridge must follow the source hypha tangent");
  assert.ok(dot(end, { x: 12, y: 4 }) > 0.98, "bridge must meet the target hypha against its outward tangent");
});
