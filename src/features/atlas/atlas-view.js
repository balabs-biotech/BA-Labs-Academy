import { mountAcademySharedAtlas } from "./adapters/mount-academy-shared-atlas.js";

const escapeText = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

export function renderAcademyAtlas(graph) {
  const { departments, domains, pathways, sections, modules } = graph.stats;
  const roots = graph.nodes.filter((node) => node.level === 0);
  const departmentRoots = roots.filter((node) => node.entity_type === "DEPARTMENT");
  const pathwayRoots = roots.filter((node) => node.entity_type === "PATHWAY");
  const mycologyCore = departmentRoots.find((node) => node.entity_key === "MYC");
  const universeRoots = departmentRoots.filter((node) => node.entity_key !== "MYC");
  const rootChips = (items, label, kind) => `
    <div class="atlas-root-group atlas-root-group--${kind}">
      <span class="atlas-root-label">${label}</span>
      <div class="atlas-root-items">${items.map((node) => `
        <button type="button" class="atlas-root-chip" data-atlas-focus="${escapeText(node.id)}">
          <small>${escapeText(node.entity_key)}</small><span>${escapeText(node.title)}</span>
        </button>`).join("")}</div>
    </div>`;
  return `
    <section class="academy-atlas academy-atlas" id="academy-atlas">
      <div class="atlas-topline">
        <div class="atlas-topline-copy">
          <span class="eyebrow">BA LABS ACADEMY · MOTEUR BIOLOGIQUE PARTAGÉ</span>
          <strong>${departmentRoots.length} racines scientifiques · MYC au centre + 8 univers satellites · ${pathways} parcours · ${sections} sections · ${modules} modules</strong>
        </div>
        <span class="atlas-engine-state" id="atlas-engine-state">Initialisation du moteur biologique partagé…</span>
      </div>
      <div class="atlas-stage" id="academy-atlas-stage">
        <canvas id="academy-atlas-canvas" aria-label="Réseau mycélien interactif des connaissances de BA Labs Academy"></canvas>
        <div class="atlas-stage-heading">
          <span class="eyebrow">COLONIE MYCÉLIENNE · SPHÈRES CONCENTRIQUES</span>
          <p>Noyau MYCOLOGIE, huit territoires angulaires et ramifications fractales · Déplacer et zoomer pour explorer</p>
        </div>
        <nav class="atlas-controls" aria-label="Contrôles du réseau">
          <button type="button" class="btn btn-square btn-sm" data-atlas-action="in" aria-label="Zoom avant">＋</button>
          <button type="button" class="btn btn-square btn-sm" data-atlas-action="out" aria-label="Zoom arrière">−</button>
          <button type="button" class="btn btn-square btn-sm" data-atlas-action="fit" aria-label="Vue générale">⌖</button>
        </nav>
        <div class="atlas-breadcrumbs" id="atlas-status" aria-live="polite">BA Labs Academy · Vue générale</div>
        <aside class="atlas-selection card" id="atlas-selection" aria-live="polite" hidden></aside>
        <div class="atlas-loading" id="atlas-loading"><span class="atlas-loading-pulse"></span><p>Construction du réseau mycélien…</p></div>
      </div>
      <nav class="atlas-root-navigation" aria-label="Accès direct aux territoires">
        ${mycologyCore ? rootChips([mycologyCore], "NOYAU CENTRAL", "core") : ""}
        ${rootChips(universeRoots, "HUIT UNIVERS SATELLITES", "departments")}
        ${rootChips(pathwayRoots, "PARCOURS", "pathways")}
      </nav>
      <div class="atlas-legend">
        <span class="legend-department">Cordons principaux</span>
        <span class="legend-section">Hyphes secondaires</span>
        <span class="legend-pathway">Anastomoses</span>
        <span class="legend-link">Relations pédagogiques</span>
      </div>
    </section>
    <section class="page-intro atlas-page-intro">
      <span class="eyebrow">BA LABS ACADEMY · CARTOGRAPHIE VIVANTE</span>
      <h1>Réseau des connaissances</h1>
      <p>Le noyau MYCOLOGIE occupe le centre. Autour de lui, huit univers se répartissent sur une première sphère ; chacun développe ses propres ramifications dans un secteur angulaire réservé. Les générations successives forment une colonie mycélienne concentrique, tandis que les anastomoses matérialisent les liens transversaux documentés.</p>
    </section>`;
}

export async function mountAcademyAtlasView(container, graph) {
  const canvas = container.querySelector("#academy-atlas-canvas");
  const state = container.querySelector("#atlas-engine-state");
  const status = container.querySelector("#atlas-status");
  const selection = container.querySelector("#atlas-selection");
  const loading = container.querySelector("#atlas-loading");
  if (!canvas || !state || !status || !selection || !loading) return () => {};
  let mounted = null;
  let destroyed = false;
  const byId = graph.byId;
  const showSelection = (node) => {
    if (!node) return;
    const source = byId.get(node.id);
    const title = source?.title || node.label;
    const type = source?.entity_type || "Élément";
    status.textContent = "BA Labs Academy · " + title;
    selection.hidden = false;
    selection.innerHTML = `
      <div class="card-body">
        <div class="atlas-selection-heading"><span class="eyebrow">${escapeText(type)} · ${escapeText(source?.entity_key || node.id)}</span><h3>${escapeText(title)}</h3></div>
        <p>${escapeText(source?.summary || source?.data?.summary || "Nœud de la cartographie pédagogique BA Labs Academy.")}</p>
        ${source?.data?.route ? `<a class="atlas-selection-link" href="${escapeText(source.data.route)}">Ouvrir la fiche ↗</a>` : ""}
      </div>`;
    if (mounted) {
      const camera = mounted.camera;
      const point = camera.worldToScreen({ x: node.x, y: node.y });
      const viewport = camera.getSnapshot().viewport;
      camera.panBy(viewport.width / 2 - point.x, viewport.height / 2 - point.y);
      mounted.render();
    }
  };
  try {
    mounted = await mountAcademySharedAtlas({
      canvas,
      graph,
      seed: "ba-labs-academy-main-shared",
      onSelect: showSelection,
      onError: (error) => {
        state.textContent = "Moteur partagé indisponible";
        loading.classList.add("is-error");
        loading.querySelector("p").textContent = "Le rendu biologique n’a pas pu démarrer. " + (error?.message || "");
      }
    });
    if (destroyed) { mounted.destroy(); return () => {}; }
    loading.hidden = true;
    state.textContent = "Moteur biologique partagé actif · " + mounted.composition.metrics.renderedNodeCount + " nœuds · " + mounted.composition.metrics.localAnastomoses + " anastomoses locales · " + mounted.composition.metrics.interterritoryAnastomoses + " ponts entre univers";
    status.textContent = "BA Labs Academy · Vue générale";
    const onControls = (event) => {
      const action = event.target.closest("[data-atlas-action]")?.dataset.atlasAction;
      if (!action) return;
      const camera = mounted.camera;
      const viewport = camera.getSnapshot().viewport;
      if (action === "in") camera.zoomAt(1.25, { x: viewport.width / 2, y: viewport.height / 2 });
      else if (action === "out") camera.zoomAt(0.8, { x: viewport.width / 2, y: viewport.height / 2 });
      else camera.fit();
      mounted.render();
    };
    const onRoot = (event) => {
      const id = event.target.closest("[data-atlas-focus]")?.dataset.atlasFocus;
      if (!id) return;
      if (mounted.select(id)) showSelection(mounted.scene.nodes.find((item) => item.id === id));
    };
    container.addEventListener("click", onControls);
    container.addEventListener("click", onRoot);
    return () => {
      destroyed = true;
      container.removeEventListener("click", onControls);
      container.removeEventListener("click", onRoot);
      mounted?.destroy();
    };
  } catch (error) {
    state.textContent = "Erreur d’initialisation du moteur biologique";
    loading.classList.add("is-error");
    loading.querySelector("p").textContent = error?.message || "Initialisation impossible.";
    console.error("[Academy Atlas]", error);
    return () => { destroyed = true; mounted?.destroy(); };
  }
}
