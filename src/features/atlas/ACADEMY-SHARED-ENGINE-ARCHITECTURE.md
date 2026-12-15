# BA Labs Academy — shared 2D biological engine

## Contract

The Academy uses the shared BA Labs graph geometry and PixiJS renderer, synchronized from `balabs-biotech/BA-lab/ecosystem-core/` at an immutable source commit. Academy-specific code remains limited to data adapters, navigation and educational interaction.

## Spatial model: nested Petri spheres

The Atlas is a **radially layered, recursively sectorized mycelial colony**, not a free-form root network.

1. **Central nucleus:** MYCOLOGIE is fixed at the origin.
2. **First sphere:** exactly eight disciplinary universes occupy one circular shell at equal angular intervals.
3. **Second sphere:** each universe expands outward inside its own reserved angular territory.
4. **Further spheres:** every child divides its parent's angular territory into weighted sub-sectors; descendants remain inside that territory at every depth.
5. **Biological texture:** curved primary hyphae, tapered terminal branches, deterministic angular variation, sector-local sibling anastomoses and a restrained ring of eight inter-universe bridges soften the geometry without destroying its hierarchy. Radial jitter is disabled: each generation occupies an exact concentric shell.

Sector widths are proportional to descendant mass. Positive angular gaps are reserved between siblings, including the circular wrap gap around the MYCOLOGIE core. Deterministic angular variation is strictly bounded by each assigned sector. Radial coordinates are exact per generation. No relaxation or territory-packing step may move a node across its assigned sector.

The MYCOLOGIE subtree occupies a compact inner colony around the central nucleus. The eight disciplinary universes begin on the first outer shell and grow through subsequent exact shells. Within each universe, visual-only local anastomoses connect sibling hyphae under the same parent; their curves bend inward and remain inside that parent's angular sector. This creates a reticulated colony without changing academic parentage.

## Scientific roots

The nine roots are MYC plus eight autonomous universes:

1. MIC — Microbiology
2. BIO — Plants
3. AGR — Ecology
4. BPR — Bioprocesses
5. BMT — Biomaterials
6. GEN — Instrumentation
7. INF — Digital
8. PHY — Physical sciences

The eight universes retain their stable department keys, canonical IDs, source bindings, hierarchy, modules and routes. The MYC core remains a real scientific root, not a decorative hub.

## Source-of-truth and navigation

The canonical Academy catalogue remains the source of truth. The eight source bindings in `academy-universe-sources.js` remain independent logical contracts. Each node retains its canonical data and route. A pathway is represented once in its primary territory; documented cross-universe relations remain evidence-bearing links and do not alter parentage.

## Rendering and interaction

The shared PixiJS renderer owns filaments, junctions, tapered terminal hyphae, local and inter-universe anastomoses, labels, zoom-dependent detail and motion. Academy opts into sector-local hyphae with `petriLocalAnastomoses: true`; consumers with their own local-link policy leave this option disabled. Label placement must avoid overlap and remain inside the viewport on desktop and mobile. Camera, pointer interaction, selection and route navigation remain independent of geometry.

## Acceptance checks

- One MYCOLOGIE nucleus at (0,0).
- Exactly eight universe anchors on one equal-radius, equal-angle shell.
- Every hierarchy child remains within its parent's recursively allocated angular sector.
- Every generation expands to a larger shell within its territory.
- Sibling sectors retain positive gaps, with adaptive reduction only when mathematically necessary.
- Every universe contains local visual-only anastomoses between sibling branches under the same parent sector.
- All canonical Academy IDs, relations and routes remain unchanged.
- Identical inputs produce identical coordinates.
- Desktop, mobile, reduced-motion, keyboard and label-collision checks pass before publication.
