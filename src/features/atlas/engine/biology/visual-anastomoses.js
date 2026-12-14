function validateOptions({ maxDistance, maxLinks, maxDegree, cellSize }) {
  if (!Number.isFinite(maxDistance) || maxDistance <= 0) throw new RangeError("maxDistance must be positive");
  if (!Number.isSafeInteger(maxLinks) || maxLinks < 0) throw new RangeError("maxLinks must be a non-negative safe integer");
  if (!Number.isSafeInteger(maxDegree) || maxDegree < 1) throw new RangeError("maxDegree must be a positive safe integer");
  if (!Number.isFinite(cellSize) || cellSize <= 0) throw new RangeError("cellSize must be positive");
  if (Math.ceil(maxDistance / cellSize) > 16) throw new RangeError("cellSize creates an excessive neighborhood search");
}

function cellKey(x, y) {
  return Math.floor(x) + ":" + Math.floor(y);
}

function endpointTangents(branches) {
  const tangents = new Map();
  for (const branch of branches) {
    const curve = branch.curve;
    if (!curve) continue;
    for (const [id, vector] of [
      [branch.target?.id, { x: curve.b.x - curve.c2.x, y: curve.b.y - curve.c2.y }],
      [branch.source?.id, { x: curve.c1.x - curve.a.x, y: curve.c1.y - curve.a.y }]
    ]) {
      if (!id) continue;
      const length = Math.hypot(vector.x, vector.y);
      if (!length) continue;
      const current = tangents.get(id);
      if (!current || (branch.width || 0) > current.width) {
        tangents.set(id, { x: vector.x / length, y: vector.y / length, width: branch.width || 0 });
      }
    }
  }
  return tangents;
}

function makeCurve(a, b, id, tangents) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy) || 1;
  const normalX = -dy / distance;
  const normalY = dx / distance;
  const bend = Math.min(28, distance * 0.08) * (id.length % 2 ? 1 : -1);
  const handle = Math.min(distance * 0.32, Math.max(18, distance * 0.22));
  const sourceTangent = tangents.get(a.id) || { x: dx / distance, y: dy / distance };
  const targetTangent = tangents.get(b.id) || { x: dx / distance, y: dy / distance };
  return {
    a: { x: a.x, y: a.y },
    c1: {
      x: a.x + sourceTangent.x * handle + normalX * bend,
      y: a.y + sourceTangent.y * handle + normalY * bend
    },
    c2: {
      x: b.x - targetTangent.x * handle + normalX * bend,
      y: b.y - targetTangent.y * handle + normalY * bend
    },
    b: { x: b.x, y: b.y }
  };
}

/**
 * Derive decorative cross-territory links without changing pedagogy edges.
 * Links are presentation-only and can be discarded/recomputed at any time.
 */
export function createVisualAnastomoses(morphology, {
  maxDistance = 220,
  maxLinks = 24,
  maxDegree = 2,
  cellSize = maxDistance,
  includeRoots = false,
  includeSameTerritory = false
} = {}) {
  if (!morphology || !Array.isArray(morphology.nodes) || !Array.isArray(morphology.branches)) {
    throw new TypeError("Anastomoses require a morphology model");
  }
  validateOptions({ maxDistance, maxLinks, maxDegree, cellSize });
  if (maxLinks === 0) return { links: [], metrics: { candidateCount: 0, linkCount: 0 } };

  const territorySet = morphology.territories instanceof Map
    ? new Set(morphology.territories.keys())
    : null;
  const candidates = morphology.nodes.filter((node) =>
    node && typeof node.id === "string" &&
    typeof node.territoryId === "string" &&
    (!territorySet || territorySet.has(node.territoryId)) &&
    Number.isFinite(node.x) && Number.isFinite(node.y) &&
    (includeRoots || node.generation > 1)
  );
  const cells = new Map();
  for (const node of candidates) {
    const key = cellKey(node.x / cellSize, node.y / cellSize);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(node);
  }

  const pairs = new Map();
  const radius = Math.ceil(maxDistance / cellSize);
  for (const node of candidates) {
    const cx = Math.floor(node.x / cellSize);
    const cy = Math.floor(node.y / cellSize);
    for (let ox = -radius; ox <= radius; ox += 1) {
      for (let oy = -radius; oy <= radius; oy += 1) {
        for (const other of cells.get(cellKey(cx + ox, cy + oy)) || []) {
          if (node.id === other.id) continue;
          const sameTerritory = node.territoryId === other.territoryId;
          if (sameTerritory && !includeSameTerritory) continue;
          // Anastomoses connect separate hyphal branches, never a parent directly to its child.
          if (node.parent === other.id || other.parent === node.id) continue;
          const distance = Math.hypot(node.x - other.x, node.y - other.y);
          if (distance > maxDistance) continue;
          const [first, second] = node.id < other.id ? [node, other] : [other, node];
          const id = "anastomosis:" + first.id + ":" + second.id;
          if (!pairs.has(id)) pairs.set(id, {
            id, source: first, target: second, distance,
            territoryIds: [...new Set([first.territoryId, second.territoryId])].sort()
          });
        }
      }
    }
  }

  const ordered = [...pairs.values()].sort((a, b) =>
    a.distance - b.distance || a.id.localeCompare(b.id)
  );
  const territoryIds = territorySet
    ? [...territorySet]
    : [...new Set(candidates.map((node) => node.territoryId))];
  if (maxLinks > 0 && maxLinks < territoryIds.length - 1) {
    throw new RangeError("maxLinks must allow a bridge network across every territory");
  }

  const parent = new Map(territoryIds.map((id) => [id, id]));
  const find = (id) => {
    while (parent.get(id) !== id) id = parent.get(id);
    return id;
  };
  const tangents = endpointTangents(morphology.branches);
  const degree = new Map();
  const selected = new Set();
  const links = [];
  const addLink = (pair) => {
    selected.add(pair.id);
    degree.set(pair.source.id, (degree.get(pair.source.id) || 0) + 1);
    degree.set(pair.target.id, (degree.get(pair.target.id) || 0) + 1);
    links.push({
      id: pair.id,
      sourceId: pair.source.id,
      targetId: pair.target.id,
      territoryIds: pair.territoryIds,
      intraTerritory: pair.territoryIds.length === 1,
      distance: pair.distance,
      visualOnly: true,
      relationshipType: "anastomosis",
      curve: makeCurve(pair.source, pair.target, pair.id, tangents)
    });
  };

  // First build the shortest spanning network: every peripheral territory
  // must communicate before optional local loops or extra cross-links appear.
  for (const pair of ordered) {
    if (links.length >= maxLinks) break;
    if (pair.territoryIds.length !== 2) continue;
    const [first, second] = pair.territoryIds;
    const a = find(first), b = find(second);
    if (a === b) continue;
    parent.set(a, b);
    addLink(pair);
  }

  // Spend the remaining link budget on nearby hyphal loops and reinforcement.
  for (const pair of ordered) {
    if (links.length >= maxLinks) break;
    if (selected.has(pair.id)) continue;
    if ((degree.get(pair.source.id) || 0) >= maxDegree || (degree.get(pair.target.id) || 0) >= maxDegree) continue;
    addLink(pair);
  }

  const connectedTerritories = new Set(territoryIds.map(find)).size <= 1 ? territoryIds.length : 0;
  return {
    links,
    metrics: {
      candidateCount: pairs.size,
      linkCount: links.length,
      territoryCount: territoryIds.length,
      connected: territoryIds.length <= 1 || connectedTerritories === territoryIds.length,
      bridgeCount: links.filter((link) => !link.intraTerritory).length
    }
  };
}
