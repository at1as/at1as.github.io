import {
  nuclearMassU,
  massBeforeU,
  massAfterU,
  massDifferenceU,
  reactionEnergyMeV,
} from "./reaction-physics.js?v=a1261bb9";
import { renderPowerCycle } from "./reaction-power.js?v=04b1fd40";
import { renderGainDiagram } from "./gain-diagram.js?v=ce6db03a";
import {
  atlasFamilies, atlasFamilyId, atlasFamilyLabel, matchesApproach,
  readApproachFilters, claimSourceLabels, sourceTypeLabel,
} from "./atlas-metadata.js?v=25096282";
import { engineeringDiagram } from "./engineering-diagrams.js?v=e53e18f8";
import { engineeringPanels } from "./engineering-content.js?v=eb0ec2bb";
import { approaches, renderMachine } from "./diagrams.js?v=6165f748";
import { balance, defaults, readScenario, targetCost } from "./model.js?v=e68462d3";
import { recordCopy, glossaryCopy } from "./reader-content.js?v=ccca2f42";
import { comparisonClaims, comparisonAssessment } from "./comparison-content.js?v=561ff1ae";
import { learningScenarios, matchingLesson, targetsPerDay } from "./learning-guide.js?v=04f66d83";
import {
  sortAtlasRows, fundingSortValues, evidenceSortValues,
  isMappedSite, isPlannedSite, mapSiteCounts, matchesFuel, selectedSites, matchesSearch, featuredClaim,
  readFundingState, fundingURLState, hasFundingFilters,
} from "./atlas-exploration.js?v=f43de26e";
import { clusterMapSites, initialMapView, mountMapViewport } from "./map-viewport.js?v=c8685510";
import {
  getEntityReactorOptions,
  getInfrastructureContent,
  getReactorContent,
} from "./reactor-content.js?v=39f8c5b3";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const human = (x) => String(x ?? "")
  .replaceAll("_", " ")
  .replace(/\br\s+and\s+d\b/gi, "R&D");
const fmt = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", n !== 0 && Math.abs(n) < 0.1
      ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 1 })
    : "Unavailable";
const params = new URLSearchParams(location.search);
const atlasViews = $$("#view-tabs [data-view]").map(button => button.dataset.view);
const defaultAtlasView = atlasViews[0];
let data, sourceMap, sourceNumbers, entityMap, world;
let atlasConfigurations = [];
const tableSort = {
  evidence: { key: "", direction: "ascending" },
  funding: { key: "", direction: "ascending" },
};
const fundingFilters = { currency: "", type: "" };
const featuredOrganizationIds = [
  "commonwealth-fusion-systems", "national-ignition-facility", "helion",
  "proxima-fusion", "focused-energy", "general-fusion",
];
let approach = params.get("approach") || "tokamak",
  machineMode = "cutaway",
  machineStage = 0,
  reactionStage = 0,
  boundary = 0,
  playMachine,
  playReaction,
  view = atlasViews.includes(params.get("view"))
    ? params.get("view")
    : defaultAtlasView,
  scenario = readScenario(params),
  comparison = new Set(
    (params.get("compare") || "").split(",").filter(Boolean),
  );
let lastFocus,
  showAllCards = false,
  fastIgnition = approach === "direct-laser" && params.get("variant") === "fast-ignition";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const categoryClass = (s) =>
  /target|plan/i.test(s)
    ? "target"
    : /model|simulat|design/i.test(s)
      ? "model"
      : /experiment|measured|predecessor/i.test(s)
        ? "experiment"
        : "neutral";
const badge = (s) =>
  `<span class="badge ${categoryClass(s)}">${categoryClass(s) === "target" ? "◇" : categoryClass(s) === "model" ? "○" : categoryClass(s) === "experiment" ? "●" : "—"} ${esc(human(s))}</span>`;
function evidenceLabels(claim) {
  return `<div class="evidence-labels">${badge(claim.category)}<span class="evidence-provenance" aria-label="Source types">${claimSourceLabels(claim, sourceMap).map(label => `<span class="source-type">${esc(label)}</span>`).join("")}</span></div>`;
}
function citations(ids = []) {
  return [...new Set(ids)]
    .filter((id) => sourceMap?.has(id))
    .map((id) => {
      const s = sourceMap.get(id);
      const label = s.publisher
        .replace("U.S. Department of Energy", "DOE")
        .replace("Department of Energy", "DOE")
        .replace("Lawrence Livermore National Laboratory", "LLNL")
        .replace("Max Planck Institute for Plasma Physics", "IPP");
      return `<span class="reference"><a class="source-link" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.title)}" aria-label="Reference ${sourceNumbers.get(id)}: ${esc(s.title)} (opens a new tab)">[${sourceNumbers.get(id)}] ${esc(label)} ↗</a><button class="source-info" data-source="${esc(id)}" aria-label="Source details: ${esc(s.title)}">ⓘ</button></span>`;
    })
    .join(" ");
}
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").style.display = "block";
  setTimeout(() => ($("#toast").style.display = "none"), 3000);
}
function updateURL(extra = {}) {
  const p = new URLSearchParams(location.search);
  Object.entries(extra).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
  history.replaceState(
    null,
    "",
    `${location.pathname}${p.size ? "?" + p : ""}${location.hash}`,
  );
}
const reactorMounts = new Map();
let reactorFactory;
function releaseReactor(host) {
  const mount = reactorMounts.get(host);
  if (!mount) return;
  mount.cancelled = true;
  mount.observer?.disconnect();
  mount.view?.dispose();
  reactorMounts.delete(host);
}
function releaseDialogReactors() {
  $$("#dialog-content .reactor-slot").forEach(releaseReactor);
}
function mountReactor(host, id, options = {}) {
  if (!host) return;
  const key =
    id +
    ":" +
    (options.variant || "") +
    ":" +
    (options.entityId || "") +
    ":" +
    !!options.fastIgnition;
  const previous = reactorMounts.get(host);
  if (previous?.key === key) return;
  const bounds = host.getBoundingClientRect();
  const displayOptionsOpen =
    host.querySelector(".reactor-display-options")?.open ??
    previous?.displayOptionsOpen ??
    true;
  const displaySettings =
    previous?.view?.getDisplaySettings?.() ??
    previous?.displaySettings;
  // Reserve the current footprint before disposal so scroll anchoring cannot
  // follow a temporarily empty viewer or a differently sized fallback image.
  if (previous?.view) host.style.height = `${host.offsetHeight}px`;
  releaseReactor(host);
  const mount = {
    key,
    cancelled: false,
    view: null,
    observer: null,
    displaySettings,
    displayOptionsOpen,
  };
  reactorMounts.set(host, mount);
  host.setAttribute("aria-busy", "true");
  host.classList.add("is-model-loading");
  host.classList.toggle("is-model-replacing", !!previous?.view);
  const modelName = esc(approaches.find((a) => a.id === id)?.name || "model");
  // Until the 3D module arrives, show the static schematic rather than an empty
  // panel. The button is only offered before loading begins; once loading, the
  // status line replaces it so the panel never says "loading" and "load" at once.
  // Organization variants (e.g. LM26) differ from the generic schematic, so they
  // keep the plain status panel.
  const genericPreview = !previous?.view && !options.variant && !options.entityId;
  host.innerHTML = !genericPreview
    ? `<div class="reactor-loading"><div class="reactor-loading-status" role="status"><button data-load-reactor>Load interactive 3D model</button></div></div>`
    : `<div class="reactor-loading reactor-loading-preview"><div class="reactor-loading-art" aria-hidden="true">${renderMachine(id, 3, options)}</div><div class="reactor-loading-status" role="status"><button data-load-reactor>Load interactive 3D model</button></div></div>`;
  const showLoading = () => {
    const status = host.querySelector(".reactor-loading-status");
    if (status)
      status.innerHTML = `<span class="reactor-spinner" aria-hidden="true"></span><p>Loading the interactive ${modelName} model…</p>`;
  };
  let loading = false;
  async function load() {
    if (loading || mount.cancelled) return;
    loading = true;
    showLoading();
    mount.observer?.disconnect();
    try {
      if (!reactorFactory) {
        const module = await import("./reactor-explorer.js?v=50d97885");
        reactorFactory = module.createReactorExplorer;
      }
      if (mount.cancelled || !host.isConnected) return;
      // Subsequent configuration changes run synchronously: no fallback flash.
      mount.view = reactorFactory(host, id, {
        ...options,
        displayOptionsOpen,
        displaySettings,
        citations,
      });
      host.style.height = "";
      host.classList.remove("is-model-loading", "is-model-replacing");
      host.removeAttribute("aria-busy");
    } catch (error) {
      if (!mount.cancelled) {
        host.style.height = "";
        host.classList.remove("is-model-loading", "is-model-replacing");
        host.removeAttribute("aria-busy");
        host.innerHTML = `<div class="reactor-loading reactor-loading-error">${renderMachine(id, 3, options)}<div><p>The 3D view could not load. The schematic and operating-cycle descriptions remain available.</p><button data-load-reactor>Retry interactive model</button></div></div>`;
        host.querySelector("[data-load-reactor]").onclick = load;
        loading = false;
      }
      console.error("Reactor explorer:", error);
    }
  }
  const loadButton = host.querySelector("[data-load-reactor]");
  if (loadButton) loadButton.onclick = load;
  if (
    previous?.view ||
    (bounds.width > 0 && bounds.top < innerHeight + 100 && bounds.bottom > -100)
  ) {
    load();
  } else {
    mount.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) load();
      },
      { rootMargin: "100px" },
    );
    mount.observer.observe(host);
  }
}
function infrastructure(entity) {
  const c = getInfrastructureContent(entity);
  if (!c) return "";
  return `<section class="infrastructure-visual"><p class="eyebrow">ENABLING INFRASTRUCTURE</p><h3>${esc(c.title)}</h3><p>${esc(c.description)}</p><div class="infra-flow">${c.stages.map((p, i) => `<button class="infra-node ${i === 0 ? "active" : ""}" data-infra-index="${i}" data-infra-entity="${entity.id}" aria-pressed="${i === 0}"><span>0${i + 1}</span><strong>${esc(p.name)}</strong></button>`).join("")}</div><p class="infrastructure-detail" aria-live="polite">${esc(c.stages[0]?.text || "")}</p></section>`;
}
function modal(title, html) {
  releaseDialogReactors();
  if (!$("#detail-dialog").open) lastFocus = document.activeElement;
  $("#dialog-eyebrow").textContent = title;
  $("#dialog-content").innerHTML = html;
  const heading = $("#dialog-content h2");
  if (heading) heading.id = "detail-title";
  if (!$("#detail-dialog").open) $("#detail-dialog").showModal();
  $("#detail-dialog").scrollTop = 0;
  $("#close-dialog").focus();
}
let sourceFocus;
$("#close-source").onclick = () => $("#source-dialog").close();
$("#source-dialog").addEventListener("close", () => {
  if (sourceFocus?.isConnected) sourceFocus.focus({ preventScroll: true });
});
$("#source-dialog").addEventListener("click", (e) => {
  if (e.target !== e.currentTarget) return;
  const r = e.target.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    e.target.close();
});
$("#close-dialog").onclick = () => $("#detail-dialog").close();
$("#detail-dialog").addEventListener("close", () => {
  releaseDialogReactors();
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  updateURL({ entity: "" });
});
$("#detail-dialog").addEventListener("click", (e) => {
  if (e.target === $("#detail-dialog")) {
    const r = e.target.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      e.target.close();
  }
});
const reactionSteps = [
  [
    "Start with the fuel",
    "Deuterium and tritium are isotopes of hydrogen: both have one proton, but deuterium has one neutron and tritium has two. Deuterium occurs naturally in water, including seawater, and can be extracted from it. Tritium is scarce in nature, so a D–T power plant needs to produce it from lithium.",
  ],
  [
    "Create the conditions",
    "High temperature makes fusion more likely when nuclei collide. Higher density means more nuclei in the same volume, increasing the collision rate. Energy confinement describes how well the fuel retains its heat. If heat escapes too quickly, the fuel cools and fusion slows.",
  ],
  [
    "Release energy",
    "At extreme temperatures, deuterium and tritium nuclei can fuse, forming a helium-4 nucleus and releasing a neutron. Together, these products have less mass than the starting nuclei. The difference becomes their kinetic energy: E = Δmc². Masses are in atomic mass units (u); energies are in million electronvolts (MeV).",
  ],
  [
    "Capture the energy",
    "The charged helium nucleus transfers its energy to the plasma. The uncharged neutron escapes into the surrounding blanket, where its energy becomes heat. Neutrons also react with lithium in the blanket to produce tritium, which is recovered and fed back into the reactor as fuel for further fusion reactions.",
  ],
  [
    "Turn heat into electricity",
    "A coolant carries heat from the blanket to a heat exchanger. In this steam cycle, that heat boils water in a separate circuit. The steam spins a turbine connected to an electrical generator. Heat that is not converted to electricity leaves through the cooling system.",
  ],
  [
    "Power the reactor and its systems",
    "Some electricity runs the same plant: heating or compressing the fuel, pumping coolant, and processing fuel. Subtract this internal demand from the generator’s output to find the net electricity available to the grid. The energy-accounting section below explores this balance.",
  ],
];
const circle = (x, y, r, fill, stroke = "none") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}"/>`;
const nucleonNumber = (x, y, number) =>
  `<text x="${x}" y="${y}" dy=".35em" text-anchor="middle" fill="#fff8ef" font-size="12" font-weight="500">${number}</text>`;
function nucleus(x, y, count, name, numbers = []) {
  const offsets =
    count === 2
      ? [
          [-9, 0],
          [9, 0],
        ]
      : count === 3
        ? [
            [-10, 6],
            [10, 6],
            [0, -11],
          ]
        : [
            [-10, -10],
            [10, -10],
            [-10, 10],
            [10, 10],
          ];
  return `<g>${offsets.map(([dx, dy], i) => circle(x + dx, y + dy, 14, i < (count === 4 ? 2 : 1) ? "#ba5e3e" : "#6a8e9c", "#f9faf5")).join("")}${offsets.map(([dx, dy], i) => numbers[i] === undefined ? "" : nucleonNumber(x + dx, y + dy, numbers[i])).join("")}<text x="${x}" y="${y + 62}" text-anchor="middle" fill="#203c40" font-size="28">${name}</text></g>`;
}
function reaction() {
  const s = reactionStage;
  $("#reaction-scale-note").hidden = s > 0;
  let content = "";
  if (s < 2) {
    content = `${s === 1 ? '<rect x="100" y="48" width="430" height="185" rx="90" fill="#eee1d0" stroke="#b78d6d" stroke-dasharray="6 6"/>' : ""}${nucleus(225, 130, 2, "Deuterium")}${nucleus(405, 130, 3, "Tritium")}<text x="315" y="138" text-anchor="middle" fill="#63776a" font-size="30">+</text><text x="315" y="265" text-anchor="middle" fill="#47634f" font-size="20">${s === 0 ? "Orange: proton · blue: neutron" : "Heat and confine the fuel"}</text>`;
  } else if (s === 2) {
    content = `${nucleus(90, 108, 2, "Deuterium", [1, 1])}${nucleus(235, 108, 3, "Tritium", [2, 2, 3])}<text x="160" y="116" fill="#63776a" font-size="25">+</text><path d="M285 108H347m-10-8 10 8-10 8" fill="none" stroke="#718772" stroke-width="3"/>${nucleus(410, 108, 4, "Helium-4", [1, 2, 1, 2])}<text x="482" y="116" text-anchor="middle" fill="#63776a" font-size="25">+</text>${circle(555, 108, 14, "#6a8e9c")}${nucleonNumber(555, 108, 3)}<text x="555" y="170" text-anchor="middle" fill="#203c40" font-size="28">Neutron</text><text x="410" y="50" text-anchor="middle" fill="#a84e2e" font-size="28">3.5 MeV</text><text x="555" y="50" text-anchor="middle" fill="#a84e2e" font-size="28">14.1 MeV</text><text x="162" y="210" text-anchor="middle" fill="#47634f" font-size="22">Before: ${massBeforeU.toFixed(6)} u</text><text x="482" y="210" text-anchor="middle" fill="#47634f" font-size="22">After: ${massAfterU.toFixed(6)} u</text><rect x="62" y="237" width="506" height="50" rx="5" fill="#e8ede2"/><text x="315" y="269" text-anchor="middle" fill="#294d40" font-size="23">Δm = ${massDifferenceU.toFixed(6)} u → ${reactionEnergyMeV.toFixed(1)} MeV</text>`;
  } else if (s === 3) {
    content = `<defs><marker id="helium-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 7 4 1 7" fill="none" stroke="#b75e37" stroke-width="1.5"/></marker><marker id="neutron-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 7 4 1 7" fill="none" stroke="#467588" stroke-width="1.5"/></marker></defs><ellipse cx="190" cy="148" rx="125" ry="91" fill="#eee1d0" stroke="#b78d6d" stroke-width="2"/><text x="190" y="213" text-anchor="middle" font-size="26" fill="#77472e">Plasma</text><circle cx="220" cy="150" r="5" fill="#faf8ef" stroke="#8a7666" stroke-width="2"/><text x="220" y="179" text-anchor="middle" font-size="16" fill="#775f4c">Fusion</text><path d="M210 145L135 96" fill="none" stroke="#b75e37" stroke-width="3" marker-end="url(#helium-arrow)"/>${circle(164, 113, 6, "#ba5e3e", "#fff8ef")}${circle(174, 113, 6, "#ba5e3e", "#fff8ef")}${circle(164, 123, 6, "#6a8e9c", "#fff8ef")}${circle(174, 123, 6, "#6a8e9c", "#fff8ef")}<text x="128" y="44" text-anchor="middle" font-size="24" fill="#a35834">Helium-4</text><text x="190" y="273" text-anchor="middle" font-size="21" fill="#a35834">Helium heats the fuel</text><path d="M232 150H492" fill="none" stroke="#467588" stroke-width="3" marker-end="url(#neutron-arrow)"/><circle cx="367" cy="150" r="9" fill="#6a8e9c" stroke="#fff8ef" stroke-width="2"/><text x="367" y="123" text-anchor="middle" font-size="24" fill="#416777">Neutron</text><rect x="497" y="62" width="111" height="177" rx="14" fill="#e2e9da" stroke="#6c866e" stroke-width="2"/><text x="552" y="33" text-anchor="middle" font-size="22" fill="#47634f">Blanket</text><text x="552" y="127" text-anchor="middle" font-size="23" fill="#47634f">Heat</text><path d="M514 150H591" stroke="#b3c2ab"/><text x="552" y="188" text-anchor="middle" font-size="23" fill="#47634f">Tritium</text><text x="552" y="216" text-anchor="middle" font-size="15" fill="#47634f">from lithium</text>`;
  } else {
    content = renderPowerCycle(s === 5);
  }
  $("#reaction-scene").innerHTML =
    `<svg viewBox="0 0 630 300" role="img" aria-label="${esc(reactionSteps[s][1] + (s === 2 ? ` Deuterium: 1 proton and 1 neutron. Tritium: 1 proton and 2 neutrons. Products: helium-4 with 2 protons and 2 neutrons, plus 1 free neutron. Before: ${massBeforeU.toFixed(6)} u. After: ${massAfterU.toFixed(6)} u. Mass difference: ${massDifferenceU.toFixed(6)} u, equivalent to ${reactionEnergyMeV.toFixed(1)} MeV.` : ""))}">${content}</svg>`;
  $("#reaction-caption").innerHTML =
    `<h3>${reactionSteps[s][0]}</h3><p>${reactionSteps[s][1]}</p>`;
  if (s === 2)
    $("#reaction-caption").innerHTML +=
      `<details class="mass-calculation"><summary>Mass calculation and source</summary><p>Nuclear rest masses, excluding electrons. Before: ${nuclearMassU.deuterium.toFixed(9)} u (deuterium) + ${nuclearMassU.tritium.toFixed(9)} u (tritium). After: ${nuclearMassU.helium4.toFixed(9)} u (helium-4) + ${nuclearMassU.neutron.toFixed(9)} u (neutron). The difference is ${((massDifferenceU / massBeforeU) * 100).toFixed(3)}% of the starting mass.</p><a href="https://physics.nist.gov/cuu/Constants/Table/allascii.txt" target="_blank" rel="noopener">NIST · 2022 CODATA masses ↗</a></details>`;
  $("#reaction-progress").textContent = `0${s + 1} / 06`;
  const reactionFocus = document.activeElement?.dataset.reaction;
  $("#reaction-steps").innerHTML = reactionSteps
    .map(
      ([t], i) =>
        `<button class="reaction-step ${i === s ? "active" : ""}" data-reaction="${i}" aria-pressed="${i === s}"><span class="number">0${i + 1}</span><strong class="step-title">${t}</strong></button>`,
    )
    .join("");
  if (reactionFocus !== undefined)
    $(`[data-reaction="${reactionFocus}"]`)?.focus({ preventScroll: true });
  $("#reaction-back").disabled = s === 0;
  $("#reaction-next").disabled = s === 5;
}
function stopReaction() {
  clearInterval(playReaction);
  playReaction = null;
  $("#reaction-play").textContent = "Play ▷";
  $("#reaction-scene").classList.remove("playing");
}
$("#reaction-back").onclick = () => {
  stopReaction();
  reactionStage = Math.max(0, reactionStage - 1);
  reaction();
};
$("#reaction-next").onclick = () => {
  stopReaction();
  reactionStage = Math.min(5, reactionStage + 1);
  reaction();
};
$("#reaction-play").onclick = () => {
  if (playReaction) return stopReaction();
  if (reactionStage === 5) reactionStage = 0;
  reaction();
  $("#reaction-play").textContent = "Pause Ⅱ";
  $("#reaction-scene").classList.add("playing");
  playReaction = setInterval(
    () => {
      reactionStage++;
      reaction();
      if (reactionStage === 5) stopReaction();
    },
    reduced ? 5000 : 3000,
  );
};
function machineId(e) {
  return (
    {
      tokamak: "tokamak",
      spherical_tokamak: "spherical",
      stellarator: "stellarator",
      magnetic_mirror: "mirror",
      levitated_dipole: "dipole",
      beam_frc: "beam-frc",
      pulsed_frc: "pulsed-frc",
      z_pinch: "z-pinch",
      magnetized_target: "magnetized-target",
      laser_indirect: "indirect-laser",
      laser_direct: "direct-laser",
      hybrid_direct_drive: "hybrid-laser",
      hybrid_fast_ignition: "hybrid-ignition",
      pulsed_power_inertial: "pulsed-power",
      electrostatic: "electrostatic",
    }[e.approachId] || null
  );
}
function setMachineMode(mode, { focus = false } = {}) {
  machineMode = mode === "cycle" ? "cycle" : "cutaway";
  if (machineMode !== "cycle") stopMachine();
  $("#machine-panel-cutaway").hidden = machineMode !== "cutaway";
  $("#machine-panel-cycle").hidden = machineMode !== "cycle";
  $$("[data-machine-mode]").forEach((btn) => {
    const active = btn.dataset.machineMode === machineMode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
    if (focus && active) btn.focus({ preventScroll: true });
  });
  if (machineMode === "cutaway") {
    mountReactor($("#reactor-explorer"), approach, { fastIgnition });
  }
}
function machine() {
  if (!approaches.some((a) => a.id === approach)) approach = "tokamak";
  const a = approaches.find((a) => a.id === approach);
  machineStage = Math.min(machineStage, a.stages.length - 1);
  $("#fast-ignition-control").hidden = approach !== "direct-laser";
  $("#fast-ignition").checked = fastIgnition;
  $("#machine-diagram").innerHTML = renderMachine(a.id, machineStage, {
    fastIgnition,
  });
  if (machineMode === "cutaway") {
    mountReactor($("#reactor-explorer"), a.id, { fastIgnition });
  }
  $("#machine-description").textContent = a.description;
  $("#machine-stage-count").textContent =
    `Stage ${machineStage + 1} of ${a.stages.length}`;
  $("#machine-stage-title").textContent = `STAGE 0${machineStage + 1}`;
  $("#machine-stage-heading").textContent = a.stages[machineStage].title;
  $("#machine-stage-text").textContent = a.stages[machineStage].text;
  $("#machine-constraint").textContent = a.constraint;
  const focusedStageButton = document.activeElement?.closest?.("[data-machine-stage]");
  const stageFocus = focusedStageButton?.dataset.machineStage;
  const stageFocusHost = focusedStageButton?.closest?.("#machine-stage-list, #machine-stage-buttons")?.id;
  $("#machine-stage-buttons").innerHTML = a.stages
    .map(
      (s, i) =>
        `<button class="${i === machineStage ? "active" : ""}" data-machine-stage="${i}" aria-label="Stage ${i + 1}: ${esc(s.title)}" aria-pressed="${i === machineStage}">${i + 1}</button>`,
    )
    .join("");
  $("#machine-stage-list").innerHTML = a.stages
    .map(
      (s, i) =>
        `<button type="button" class="${i === machineStage ? "active" : ""}" data-machine-stage="${i}" aria-pressed="${i === machineStage}"><span>0${i + 1}</span>${esc(s.title)}</button>`,
    )
    .join("");
  if (stageFocus !== undefined && stageFocusHost)
    $(`#${stageFocusHost} [data-machine-stage="${stageFocus}"]`)?.focus({ preventScroll: true });
  $("#machine-back").disabled = machineStage === 0;
  $("#machine-next").disabled = machineStage === a.stages.length - 1;
  $("#approach-select").value = approach;
  $$("[data-config-step]").forEach(button => {
    const select = document.getElementById(button.dataset.select);
    if (!select) return;
    const nextIndex = select.selectedIndex + Number(button.dataset.configStep);
    button.disabled = nextIndex < 0 || nextIndex >= select.options.length;
  });
  if (data) {
    const entities = data.entities.filter((e) =>
      machineId(e) === approach && (!fastIgnition || getEntityReactorOptions(e)?.fastIgnition),
    );
    $("#machine-entities").innerHTML = entities.length
      ? `<span class="machine-footer-label">PURSUED BY</span><div class="entity-chips">${entities
          .map((e) => `<button type="button" data-entity="${e.id}">${esc(e.name)}</button>`)
          .join("")}</div>`
      : "";
    $("#machine-sources").innerHTML = citations(
      getReactorContent(a.id, { fastIgnition }).sourceIds,
    );
  }
}
function stopMachine() {
  clearInterval(playMachine);
  playMachine = null;
  $("#machine-play").textContent = "Play ▷";
}
function selectMachine(id) {
  stopMachine();
  approach = id;
  if (id !== "direct-laser") fastIgnition = false;
  machineStage = 0;
  machine();
  updateURL({ approach: id, variant: fastIgnition ? "fast-ignition" : "" });
}
$("#fast-ignition").onchange = (e) => {
  fastIgnition = e.target.checked;
  machine();
  updateURL({ variant: fastIgnition ? "fast-ignition" : "" });
};
$("#approach-select").onchange = (e) => selectMachine(e.target.value);
$("#machine-back").onclick = () => {
  stopMachine();
  machineStage--;
  machine();
};
$("#machine-next").onclick = () => {
  stopMachine();
  machineStage++;
  machine();
};
$("#machine-play").onclick = () => {
  if (playMachine) return stopMachine();
  const a = approaches.find((a) => a.id === approach);
  if (machineStage === a.stages.length - 1) machineStage = 0;
  machine();
  $("#machine-play").textContent = "Pause Ⅱ";
  playMachine = setInterval(
    () => {
      machineStage++;
      machine();
      if (machineStage === a.stages.length - 1) stopMachine();
    },
    reduced ? 5000 : 3000,
  );
};
const boundaryData = [
  {
    title: "Fuel gain",
    formula: "Fusion energy ÷ energy absorbed by the fuel",
    text: "This ratio counts energy coupled into the fuel. For example, absorbing 1 MJ and releasing 2 MJ gives a fuel gain of 2. The OMEGA example below uses a narrower definition based on the hot spot alone.",
    caveatLabel: "Outside this box",
    caveat: "Laser-driver electricity, energy lost hitting the target shell, turbine conversion losses, and all other plant power.",
  },
  {
    title: "Target gain",
    formula: "Fusion energy ÷ driver energy delivered to the target",
    text: "Widens the box on the same laser machine to wrap the whole target assembly, including energy lost before reaching the fuel.",
    caveatLabel: "Outside this box",
    caveat: "Electricity powering the lasers and facility, plus heat-to-electricity conversion losses.",
  },
  {
    title: "Plasma Q",
    formula: "Fusion power ÷ external heating delivered to the plasma",
    text: "The magnetic-confinement equivalent: wraps the plasma itself, comparing fusion power against external heating (excluding self-heating).",
    caveatLabel: "Outside this box",
    caveat: "Electricity lost generating that heat, magnet and cooling loads, and turbine conversion losses.",
  },
  {
    title: "Electrical recovery",
    formula: "Electricity returned − pulse input − other plant loads",
    text: "Wraps a pulsed machine’s drive and inductive recovery circuit—where returned electricity mixes recycled pulse input with any new fusion energy.",
    caveatLabel: "Still outside the pulse",
    caveat: "Cooling, pumps, and fuel processing sit outside the pulse circuit and must be subtracted with energy storage restored to its starting level.",
  },
  {
    title: "Whole plant",
    formula: "Gross electricity − driver demand − other plant loads",
    text: "Wraps the entire power station. This is the only boundary that decides whether the plant exports electricity or draws power from the grid.",
    caveatLabel: "For a real plant",
    caveat: "Net export must stay positive across startup, sustained or repeated operation, and shutdown with no net drain on stored energy.",
  },
];
function boundaries() {
  const b = boundaryData[boundary];
  if (!$("#boundary-tabs").children.length)
    $("#boundary-tabs").innerHTML = boundaryData
      .map(
        (x, i) =>
          `<button id="boundary-tab-${i}" role="tab" aria-controls="boundary-panel" aria-label="${i + 1}. ${esc(x.title)}" data-boundary="${i}"><svg class="boundary-tab-number" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><defs><mask id="boundary-number-${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="white"/><text x="12" y="12" dy=".35em" text-anchor="middle" fill="black" font-size="13" font-weight="700">${i + 1}</text></mask></defs><circle cx="12" cy="12" r="12" fill="currentColor" mask="url(#boundary-number-${i})"/></svg><span>${x.title}</span></button>`,
      )
      .join("");
  $$("[data-boundary]").forEach((button, i) => {
    button.classList.toggle("active", i === boundary);
    button.setAttribute("aria-selected", i === boundary);
    button.tabIndex = i === boundary ? 0 : -1;
  });
  $("#boundary-panel").setAttribute(
    "aria-labelledby",
    `boundary-tab-${boundary}`,
  );
  $("#boundary-visual").innerHTML = renderGainDiagram(boundary);
  $("#boundary-caption").innerHTML =
    `<h3>${b.title}</h3><div><strong>${b.formula}</strong><p>${b.text}</p><p class="boundary-caveat"><strong>${b.caveatLabel}:</strong> ${b.caveat}</p></div>`;
  $$("[data-boundary-example]").forEach((example) => {
    example.hidden = Number(example.dataset.boundaryExample) !== boundary;
  });
}
$("#boundary-tabs").addEventListener("keydown", (event) => {
  const directions = {
    ArrowRight: 1,
    ArrowLeft: -1,
    Home: -boundary,
    End: boundaryData.length - 1 - boundary,
  };
  if (!(event.key in directions)) return;
  event.preventDefault();
  boundary =
    (boundary + directions[event.key] + boundaryData.length) %
    boundaryData.length;
  boundaries();
  $(`#boundary-tab-${boundary}`).focus({ preventScroll: true });
});
const sliderMeta = {
  gain: ["Fusion gain", 0, 100, 0.1, "×"],
  heating: ["Heating delivered to plasma", 0, 200, 1, "MW"],
  energy: ["Driver energy delivered per shot", 0, 20, 0.1, "MJ"],
  rate: ["Repetition rate", 0, 20, 0.1, "Hz"],
  driver: ["Electric-to-driver efficiency", 1, 100, 1, "%"],
  thermal: ["Heat-to-electric efficiency", 0, 60, 1, "%"],
  capture: ["Fusion energy captured", 0, 100, 1, "%"],
  aux: ["Other plant electrical demand", 0, 500, 1, "MW"],
};
// A shared scenario should still reproduce the displayed inputs after a reset
// or mode change. Keep ordinary visits free of calculator parameters.
function syncSharedScenario() {
  if (Object.keys(scenario).some(key => params.has(key)))
    updateURL(Object.fromEntries(new URLSearchParams(scenario)));
}
function calcControls() {
  syncSharedScenario();
  const mode = scenario.mode;
  $(".published-scenario").hidden = mode === "continuous";
  $("#calculator-guide").hidden = mode !== "continuous";
  $$("[data-mode]").forEach((b) => {
    const selected =
      b.dataset.mode === mode ||
      (b.dataset.mode === "pulsed" && mode === "inertia");
    b.classList.toggle("active", selected);
    b.setAttribute("aria-pressed", selected);
  });
  $("#calc-context").innerHTML =
    mode === "inertia"
      ? `<strong>PUBLISHED EXAMPLE · Inertia Phase I roadmap</strong><p>Starting values from Inertia’s proposed Phase I plant design</p><details class="scenario-background"><summary>Published inputs and source</summary><p>Phase I roadmap inputs: target gain 25, 10 MJ per shot at 10 Hz, 12% laser efficiency, 45% heat-to-electric efficiency, and 5 MJ of other electricity use per shot (50 MW at 10 Hz). Unrounded arithmetic gives 241.7 MW versus the roadmap’s ~250 MW headline. Inertia’s separate Thunderwall unit target (10% wall-plug efficiency) and 1.5 GW commercial plant goal come from different development phases.</p>${citations(["ALT_INERTIA_PHASE1"])}</details>`
      : "Example inputs for a hypothetical plant";
  const keys = [
    "gain",
    ...(mode === "continuous" ? ["heating"] : ["energy", "rate"]),
    "driver",
    "thermal",
    "capture",
    "aux",
  ];
  $("#calc-controls").innerHTML = keys
    .map((k) => {
      const [baseLabel, min, max, step, unit] =
        k === "aux" && mode === "inertia"
          ? ["Other electricity per shot", 0, 50, 0.1, "MJ"]
          : sliderMeta[k];
      const label =
        k === "gain"
          ? mode === "continuous"
            ? "Plasma gain Q"
            : "Target gain"
          : k === "driver" && mode === "continuous"
            ? "Electricity-to-heating efficiency"
            : baseLabel;
      const v = scenario[k] * (unit === "%" ? 100 : 1);
      return `<div class="slider-row"><label for="input-${k}">${label}</label><output id="output-${k}" for="input-${k}">${fmt(v)} ${unit}</output><input id="input-${k}" data-input="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${v}" aria-valuetext="${fmt(v)} ${unit}"${k === "rate" ? ' aria-describedby="target-throughput"' : ""}>${k === "rate" ? '<p id="target-throughput" class="target-throughput"></p>' : ""}</div>`;
    })
    .join("");
  calc();
}
function calc() {
  const p = scenario,
    r = balance(p);
  if (r.error) {
    $("#net-number").textContent = r.error;
    return;
  }
  $("#net-number").classList.toggle("negative", r.net < 0);
  $("#net-number").innerHTML =
    `${r.net > 0 ? "+" : ""}${fmt(r.net)}<small>MW</small><span>${r.net < 0 ? "Net consumption" : r.net > 0 ? "Net electricity to the grid" : r.gross === 0 && r.consumption === 0 ? "No electricity generated or consumed" : "Electrical break-even"}</span>`;
  const lesson = matchingLesson(p);
  $$("[data-lesson]").forEach(button => button.setAttribute("aria-pressed", button.dataset.lesson === lesson));
  $("#calc-lesson-note").hidden = !lesson;
  $("#calc-lesson-note").textContent = lesson === "loss"
    ? "Q = 10, but at 25% heating efficiency the heating system draws 200 MW to deliver 50 MW to the plasma. Gross generation is 200 MW, so another 50 MW of plant demand leaves a 50 MW electrical deficit."
    : lesson === "surplus" ? "The fusion power is still 500 MW and Q is still 10. At 50% heating efficiency, heating draws 100 MW instead of 200 MW, leaving 50 MW for the grid after other plant demand." : "";
  if ($("#target-throughput")) $("#target-throughput").textContent = `${fmt(targetsPerDay(p.rate))} targets per 24 hours of continuous firing at this rate`;
  const max = Math.max(r.fusion, r.gross, r.driver, r.aux, 1);
  $("#power-flow").innerHTML = [
    ["Fusion power", r.fusion, "fusion"],
    ["Gross electricity", r.gross, ""],
    ["Driver demand", r.driver, "demand"],
    ["Other plant demand", r.aux, "demand"],
  ]
    .map(
      ([label, v, c]) =>
        `<div class="power-row"><div><span>${label}</span><strong>${fmt(v)} MW</strong></div><div class="power-bar-track"><div class="power-bar ${c}" style="width:${(v / max) * 100}%"></div></div></div>`,
    )
    .join("");
  const scale = Math.max(r.gross, r.consumption, 1);
  $("#signed-axis").innerHTML =
    `<span class="axis-zero">0</span><span class="axis-dot" style="left:${50 + (r.net / scale) * 47}%;background:${r.net < 0 ? "#b15130" : "#2e6451"}"></span><div class="axis-labels"><span>−${fmt(scale)} MW · consumption</span><span>+${fmt(scale)} MW · export</span></div>`;
  $("#threshold").textContent =
    r.threshold === null
      ? "Break-even gain unavailable: no delivered or captured electrical energy"
      : `Electrical break-even gain ≈ ${fmt(r.threshold)} with these assumptions`;
  $("#equations").innerHTML =
    `<code>Fusion = ${p.mode === "continuous" ? `${fmt(p.gain)} × ${fmt(p.heating)}` : `${fmt(p.energy)} × ${fmt(p.gain)} × ${fmt(p.rate)}`} = ${fmt(r.fusion)} MW<br>Gross = ${p.thermal} × ${p.capture} × ${fmt(r.fusion)} = ${fmt(r.gross)} MW<br>Driver = ${fmt(r.delivered)} / ${p.driver} = ${fmt(r.driver)} MW<br>${p.mode === "inertia" ? `Other = ${fmt(p.aux)} MJ × ${fmt(p.rate)} Hz = ${fmt(r.aux)} MW<br>` : ""}Net = ${fmt(r.gross)} − ${fmt(r.driver)} − ${fmt(r.aux)} = ${fmt(r.net)} MW</code>`;
  $("#target-cost").textContent =
    p.mode === "continuous"
      ? "Select a pulsed mode to estimate the contribution of target manufacturing to electricity cost"
      : `${fmt(targetsPerDay(p.rate))} targets per operating day. At a hypothetical $1 per target: ${r.net > 0 ? "$" + fmt(targetCost(p.rate, 1, r.net)) + "/MWh of delivered electricity" : "cost per delivered MWh unavailable with nonpositive net output"}. This reflects target cost alone, not total electricity cost.`;
}
$("#calc-controls").oninput = (e) => {
  const k = e.target.dataset.input;
  if (!k) return;
  const unit =
    k === "aux" && scenario.mode === "inertia" ? "MJ" : sliderMeta[k][4];
  scenario[k] = +e.target.value / (unit === "%" ? 100 : 1);
  e.target.setAttribute("aria-valuetext", `${fmt(+e.target.value)} ${unit}`);
  $("#output-" + k).textContent = `${fmt(+e.target.value)} ${unit}`;
  calc();
};
$("#calc-controls").onchange = syncSharedScenario;
$("#calc-reset").onclick = () => {
  scenario = { ...defaults[scenario.mode] };
  calcControls();
};
$("#calc-share").onclick = async () => {
  const u = new URL(location.href);
  u.search = new URLSearchParams(scenario);
  u.hash = "gain";
  try {
    await navigator.clipboard.writeText(u.href);
    toast("Scenario link copied");
  } catch {
    modal(
      "SCENARIO LINK",
      `<h2>Your scenario</h2><p><a href="${esc(u.href)}">${esc(u.href)}</a></p>`,
    );
  }
};
function recordConditions(r) {
  const notes = [];
  if (r.ion_temperature_c)
    notes.push(`Ion temperature: ${fmt(r.ion_temperature_c / 1e6)} million °C`);
  if (r.fuel) notes.push(`Fuel: ${r.fuel}`);
  if (r.duration_s) notes.push(`Pulse duration: ${fmt(r.duration_s)} s`);
  if (r.fusion_power_mw)
    notes.push(
      `Fusion power: ${fmt(r.fusion_power_mw)} MW; external heating: ${fmt(r.heating_power_mw)} MW`,
    );
  if (r.measurement_type === "peak_not_pulse_average")
    notes.push("Peak value, not a pulse average");
  return notes.length ? `<p>${notes.map(esc).join("<br>")}</p>` : "";
}
function recordMeasurement(r) {
  const copy = recordCopy[r.metric];
  return `${esc(copy?.label || human(r.metric))}<br><b>${esc(r.reported_display || String(r.value))} ${r.unit === "ratio" ? "×" : esc(r.unit)}</b><p>${esc(copy?.explanation || human(r.boundary))}</p>${recordConditions(r)}`;
}
function records() {
  if (!data) return;
  const mode = $("#record-select").value;
  $("#nif-record-note").hidden = mode !== "nif";
  const rows = data.results.filter((r) =>
    mode === "nif"
      ? r.metric === "target gain"
      : mode === "energy"
        ? r.metric === "fusion energy"
        : mode === "plasma"
          ? r.metric === "plasma gain peak"
          : r.unit === "s",
  );
  let svg = "";
  if (mode === "nif") {
    const min = Date.parse("2022-01-01"),
      max = Date.parse("2027-01-01");
    const x = (d) => 55 + ((Date.parse(d) - min) / (max - min)) * 570,
      y = (v) => 230 - v * 40;
    svg = [0, 1, 2, 3, 4, 5]
      .map(
        (v) =>
          `<line x1="55" y1="${y(v)}" x2="625" y2="${y(v)}" stroke="#d4dbcf" ${v === 1 ? 'stroke-dasharray="4 4"' : ""}/><text x="35" y="${y(v) + 4}" fill="#708171" font-size="11">${v}</text>`,
      )
      .join("");
    svg += [2022, 2023, 2024, 2025, 2026, 2027]
      .map(
        (v) =>
          `<text x="${x(v + "-01-01")}" y="251" text-anchor="middle" fill="#708171" font-size="10">${v}</text>`,
      )
      .join("");
    svg += rows
      .map(
        (r) =>
          `<circle cx="${x(r.date)}" cy="${y(r.value)}" r="5" fill="#b9633d"/><text x="${x(r.date)}" y="${y(r.value) - 13}" fill="#9a4e31" text-anchor="middle" font-size="12">${esc((r.reported_display || String(r.value)).replace("approximately ", "≈"))}</text>`,
      )
      .join("");
    svg +=
      '<text x="60" y="23" font-size="11" fill="#5d7565">TARGET GAIN · SELECTED PUBLISHED SHOTS</text>';
    $("#record-chart").innerHTML =
      `<p class="record-context">The National Ignition Facility (NIF) at Lawrence Livermore National Laboratory in California uses powerful lasers to compress tiny fuel targets in fusion experiments.</p><svg viewBox="0 0 650 270" role="img" aria-label="Selected NIF target gain shots from December 2022 to June 2026; all data in the table below">${svg}</svg><p class="quiet">Selected published shots, not every attempt. An inconsistent October 2025 LLNL entry is excluded from this series.</p>`;
  } else
    $("#record-chart").innerHTML =
      mode === "duration"
        ? `<p class="record-context">A power plant must maintain useful fusion conditions for long periods, or repeat pulses reliably, to deliver electricity over time. Duration is therefore an important goal alongside net energy gain, but a long plasma discharge alone does not demonstrate sustained fusion or net electricity.</p><p class="quiet">These experiments use different operating regimes; their durations are not points on one interchangeable progress scale.</p>`
        : `<p class="record-context">JET, the Joint European Torus, was a European experimental tokamak at Culham in Oxfordshire, England. It operated until 2023 and studied fusion using deuterium and tritium.</p><p class="quiet">${mode === "plasma" ? "Peak plasma gain uses external heating delivered to the plasma. It is not an electrical gain." : "Fusion energy is measured in MJ. It is not grid electricity or a power rating."}</p>`;
  $("#record-table").innerHTML =
    `<details ${mode !== "nif" ? "open" : ""}><summary>Data and sources · ${rows.length} ${rows.length === 1 ? "result" : "results"}</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Experiment results"><table class="data-table"><thead><tr><th>Experiment / date</th><th>What was measured</th><th>Evidence</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.facility)}<br>${esc(r.date)}<br><small>${esc(human(r.date_role || "event date"))}</small></td><td>${recordMeasurement(r)}${r.fusion_energy_mj !== undefined ? `<p>Yield: ${r.fusion_energy_mj}${r.fusion_energy_uncertainty_mj ? " ± " + r.fusion_energy_uncertainty_mj : ""} MJ<br>Delivered driver: ${r.driver_energy_mj === null ? "not supplied" : r.driver_energy_mj + " MJ"}</p>` : ""}</td><td>${evidenceLabels(r)}${citations(r.sourceIds)}</td></tr>`).join("")}</tbody></table></div></details>`;
}
$("#record-select").onchange = records;
function groupedDesignOptions(designs) {
  return atlasFamilies.map(family => {
    const options = designs
      .filter(design => design.family === family.id)
      .map(design => `<option value="${esc(design.id)}">${esc(design.name)}</option>`)
      .join("");
    return options ? `<optgroup label="${esc(family.label)}">${options}</optgroup>` : "";
  }).join("");
}
function refreshConfigurationFilter(preferred = "") {
  const family = $("#filter-family").value;
  const designs = atlasConfigurations.filter(design => !family || design.family === family);
  const select = $("#filter-configuration");
  select.innerHTML = `<option value="">${designs.length ? "All reactor designs" : "No reactor design — enabling systems"}</option>` +
    groupedDesignOptions(designs);
  select.disabled = !designs.length;
  select.value = designs.some(design => design.id === preferred) ? preferred : "";
}
function selectAtlasConfiguration(id) {
  const selected = atlasConfigurations.find(c => c.id === id);
  $("#filter-family").value = selected?.family || "";
  refreshConfigurationFilter(selected?.id);
}
function selectedEntities() {
  const q = $("#atlas-search").value.trim(),
    f = $("#filter-family").value,
    configuration = $("#filter-configuration").value,
    fuel = $("#filter-fuel").value,
    role = $("#filter-role").value,
    country = $("#filter-country").value,
    evidence = $("#filter-evidence").value;
  return data.entities.filter(
    (e) =>
      matchesSearch(e, q) &&
      matchesApproach(e, f, configuration) &&
      matchesFuel(e, fuel) &&
      (!role || (e.roles || [e.role]).includes(role)) &&
      (!country || e.locations.some((l) => l.country === country)) &&
      (!evidence || e.claims.some((c) => c.category === evidence)),
  );
}
function approachOverview() {
  const companies = data.entities.filter((e) =>
    (e.roles || [e.role]).includes("developer"),
  );
  const counts = new Map();
  for (const e of companies) {
    const id = e.approachId || "unclassified";
    if (!counts.has(id))
      counts.set(id, {
        id,
        name:
          approaches.find((a) => a.id === machineId(e))?.name ||
          "Other approaches",
        count: 0,
      });
    counts.get(id).count++;
  }
  const rows = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const maximum = Math.max(1, ...rows.map((r) => r.count));
  $("#approach-overview-count").textContent =
    `${companies.length} developers in this atlas · 22 Oct 2026`;
  $("#approach-chart").innerHTML = rows
    .map(
      (r) =>
        `<button data-approach-filter="${esc(r.id)}" aria-pressed="false" aria-label="${esc(r.name)}: ${r.count} ${r.count === 1 ? "company" : "companies"}; show companies"><span class="approach-bar-label">${esc(r.name)}</span><span class="approach-bar-track" aria-hidden="true"><span style="width:${(r.count / maximum) * 100}%"></span></span><strong>${r.count}</strong></button>`,
    )
    .join("");
}
function entityCard(e) {
  const claim = featuredClaim(e, $("#filter-evidence").value);
  return `<article class="entity-card"><div class="card-top"><span>${esc(atlasFamilyLabel(e.family))} · ${esc(e.role === "public" ? "public research" : e.role)}</span><label><input type="checkbox" data-compare="${e.id}" aria-label="Compare ${esc(e.name)}" ${comparison.has(e.id) ? "checked" : ""}> Compare</label></div><h3><button data-entity="${e.id}">${esc(e.name)}</button></h3><p>${esc(e.approach)}<br>${esc(e.locations[0]?.country || "Location not listed")}</p><div class="card-evidence">${claim ? evidenceLabels(claim) + `<p>${esc(claim.displayText || claim.text)}</p>${claim.date ? `<p class="detail-meta">${esc(claim.dateRole)}: ${esc(claim.date)}</p>` : ""}<div class="citation">${citations(claim.sourceIds)}</div>` : "<p>No result included</p>"}</div><div class="card-bottom"><span>${e.claims.length} records</span><button data-entity="${e.id}">Open field notes ↗</button></div></article>`;
}
function sortHeader(table, key, label, { disabled = false, sortLabel = label } = {}) {
  const state = tableSort[table], active = state.key === key;
  const next = active && state.direction === "ascending" ? "descending" : "ascending";
  const description = disabled ? "Choose an original currency to sort amounts" : `Sort by ${sortLabel.toLowerCase()}, ${next}`;
  return `<th scope="col"${active ? ` aria-sort="${state.direction}"` : ""}><button type="button" class="table-sort" data-table-sort="${table}" data-sort-key="${key}" aria-label="${esc(description)}" title="${esc(description)}" ${disabled ? 'disabled aria-describedby="fund-sort-note"' : ""}><span>${esc(label)}</span><span class="sort-arrow" aria-hidden="true">${active ? state.direction === "ascending" ? "↑" : "↓" : "↕"}</span></button></th>`;
}
function fuelContexts(e) {
  return e.fuel_contexts || {
    experimental: { text: e.displayExperimentalFuel || e.experimentalFuel || "Not specified" },
    commercial: { text: e.intendedFuel || "Not specified" },
  };
}
function fuelSummary(e) {
  const labels = { experimental: "Experiment", planned_research: "Planned research", commercial: "Intended plant fuel" };
  return Object.entries(fuelContexts(e))
    .filter(([key, item]) => item.status !== "not_established" && !(key === "commercial" && item.status === "not_applicable"))
    .map(([key, item]) => `<p><strong>${labels[key]}:</strong> ${esc(item.text)}</p>${citations(item.source_ids)}`)
    .join("");
}
function fuelDetails(e) {
  const contexts = fuelContexts(e);
  const labels = { experimental: "Experimental fuel / status", planned_research: "Planned research fuel", commercial: "Intended commercial fuel" };
  return `<div class="methodology-grid" style="margin-top:25px;gap:30px">${Object.entries(contexts).map(([key, context]) => `<div><h4>${labels[key]}</h4><p>${esc(context.text)}</p>${citations(context.source_ids)}</div>`).join("")}</div>`;
}
function financingType(row) {
  return row.status === "conditional_loi" ? `Proposed ${human(row.type)} (letter of intent)` : human(row.type);
}
function financingSummary(e) {
  return `<p>${esc(e.displayFundingSummary || e.fundingSummary || "Not reported")}</p>${e.fundingSummaryNote ? `<p>${esc(e.fundingSummaryNote)}</p>` : ""}${citations(e.fundingSummarySourceIds)}`;
}
function evidenceTable(entities) {
  const state = tableSort.evidence;
  const category = $("#filter-evidence").value;
  const rows = sortAtlasRows(entities, evidenceSortValues[state.key], state.direction);
  $("#atlas-content").innerHTML =
    `<div class="table-scroll" tabindex="0" role="region" aria-label="Evidence table"><table class="data-table"><thead><tr>${sortHeader("evidence", "organization", "Organization")}${sortHeader("evidence", "approach", "Approach / fuel", { sortLabel: "reactor approach" })}<th scope="col">Included evidence</th><th scope="col">Announced target</th><th scope="col">Financing snapshot</th></tr></thead><tbody>${rows
        .map((e) => {
          const c = category && category !== "Announced target" ? featuredClaim(e, category)
              : e.claims.find((c) => !/target/i.test(c.category)),
            t = e.claims.find((c) => /target/i.test(c.category));
          return `<tr><td><button data-entity="${e.id}">${esc(e.name)}</button><p>${esc(e.locations[0]?.place || "Unknown")}</p></td><td>${esc(e.approach)}${fuelSummary(e)}</td><td>${c ? evidenceLabels(c) + `<p>${esc(c.displayText || c.text)}</p>${c.date ? `<p class="detail-meta">${esc(c.dateRole)}: ${esc(c.date)}</p>` : ""}` + citations(c.sourceIds) : "None included"}</td><td>${t ? evidenceLabels(t) + `<p>${esc(t.displayText || t.text)}</p>${t.date ? `<p class="detail-meta">${esc(t.dateRole)}: ${esc(t.date)}</p>` : ""}` + citations(t.sourceIds) : "None listed"}</td><td>${financingSummary(e)}</td></tr>`;
        })
        .join("")}</tbody></table></div>`;
}
function updateFilterIndicators() {
  const advancedCount = $$("#atlas-more-filters select").filter(
    (s) => s.value,
  ).length;
  $("#advanced-filter-count").textContent = advancedCount
    ? `· ${advancedCount} active`
    : "";
  $("#clear-filters").hidden =
    !advancedCount &&
    !hasFundingFilters(fundingFilters) &&
    !$("#filter-family").value &&
    !$("#filter-configuration").value &&
    !$("#atlas-search").value.trim();
}
function atlas() {
  if (!data) return;
  mapController?.dispose();
  mapController = null;
  updateFilterIndicators();
  $("#country-filter-label").textContent = view === "sites" ? "Site country" : "Organization presence";
  const entities = selectedEntities();
  $$("[data-approach-filter]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      $("#filter-configuration").value === button.dataset.approachFilter &&
        $("#filter-role").value === "developer",
    );
  });
  highlightAtlasView();
  const previewAvailable = view === "cards" && entities.length === data.entities.length &&
    entities.length > featuredOrganizationIds.length;
  const toggle = $("#show-all-cards");
  toggle.hidden = !previewAvailable;
  let cards = entities;
  let count = `${entities.length} of ${data.entities.length} organizations`;
  if (previewAvailable) {
    const featured = featuredOrganizationIds.map(id => entityMap.get(id)).filter(Boolean);
    cards = showAllCards ? [...featured, ...entities.filter(e => !featured.includes(e))] : featured;
    if (!showAllCards) count = `Showing ${cards.length} of ${entities.length} organizations`;
    toggle.textContent = showAllCards ? "Show fewer organizations" : `Explore all ${entities.length} organizations ↓`;
    toggle.setAttribute("aria-expanded", String(showAllCards));
  }
  $("#result-count").textContent = `${count} · 22 Oct 2026 snapshot`;
  if (view === "cards" && entities.length)
    $("#atlas-content").innerHTML = `<div class="entity-grid">${cards.map(entityCard).join("")}</div>`;
  if (view === "table") evidenceTable(entities);
  if (view === "funding") funding(entities);
  if (view === "sites") sites(entities);
  if (!entities.length && view !== "sites")
    $("#atlas-content").innerHTML =
      '<div class="empty"><h3>No matching organizations</h3><p>Try a broader search or clear the filters</p></div>';
  tray();
  updateURL({
    view: view === defaultAtlasView ? "" : view,
    q: $("#atlas-search").value,
    family: $("#filter-family").value,
    configuration: $("#filter-configuration").value,
    fuel: $("#filter-fuel").value,
    role: $("#filter-role").value,
    country: $("#filter-country").value,
    evidence: $("#filter-evidence").value,
    ...fundingURLState(fundingFilters, tableSort.funding),
  });
}
function fundingRows(entities) {
  return entities.flatMap(e => e.funding.map(f => ({ ...f, entity: e })));
}
function renderFundingRows(rows) {
  const currency = $("#fund-currency").value,
    type = $("#fund-type").value,
    state = tableSort.funding;
  fundingFilters.currency = currency;
  fundingFilters.type = type;
  // An amount ordering must never carry over into a mixed-currency view.
  if (!currency && state.key === "amount") state.key = "";
  updateFilterIndicators();
  updateURL(fundingURLState(fundingFilters, state));
  $("#fund-sort-note").textContent = currency
    ? "Amounts sort by their stated figures, including estimates and bounds, with qualifiers attached"
    : "Choose an original currency to sort amounts";
  const filtered = rows.filter(row => (!currency || row.currency === currency) && (!type || row.type === type));
  const organizations = new Set(filtered.map(row => row.entity.id)).size;
  $("#result-count").textContent =
    `${filtered.length} financing ${filtered.length === 1 ? "record" : "records"} · ${organizations} ${organizations === 1 ? "organization" : "organizations"} · 22 Oct 2026 snapshot`;
  if (!filtered.length) {
    $("#fund-table").innerHTML = '<p class="empty">No financing observations match these filters</p>';
    return;
  }
  $("#fund-table").innerHTML =
    `<table class="data-table funding-table"><thead><tr>${sortHeader("funding", "organization", "Organization")}${sortHeader("funding", "date", "Date")}${sortHeader("funding", "amount", "Amount as reported", { disabled: !currency })}${sortHeader("funding", "type", "Type")}<th scope="col">Scope, conditions, and sources</th></tr></thead><tbody>${sortAtlasRows(filtered, fundingSortValues[state.key], state.direction)
      .map(row => `<tr><td><button data-entity="${row.entity.id}">${esc(row.entity.name)}</button></td><td class="fund-date">${esc(row.date || "Undated")}</td><td>${esc(row.amountLabel || "Undisclosed")}</td><td>${esc(financingType(row))}${row.superseded_by ? "<br><b>Superseded amount</b>" : ""}</td><td>${esc(row.displayScope || row.scope)}<p>${citations(row.sourceIds)}</p></td></tr>`)
      .join("")}</tbody></table>`;
}
function funding(entities) {
  const rows = fundingRows(entities);
  const allRows = fundingRows(data.entities);
  const currencies = [...new Set(allRows.map(row => row.currency).filter(Boolean))].sort(),
    types = [...new Set(allRows.map(row => row.type))].sort();
  $("#atlas-content").innerHTML =
    `<p class="funding-note">Figures distinguish individual rounds, cumulative totals, grants, conditional commitments, debt, and cash balances. Money raised is not cash on hand, and cumulative totals include earlier rounds, so no industry aggregate is calculated.</p><div class="funding-filters"><label>Original currency<select id="fund-currency"><option value="">All currencies</option>${currencies.map(c => `<option>${esc(c)}</option>`).join("")}</select></label><label>Accounting basis<select id="fund-type"><option value="">All types</option>${types.map(t => `<option>${esc(t)}</option>`).join("")}</select></label></div><p class="table-sort-note" id="fund-sort-note"></p><div class="table-scroll" id="fund-table" tabindex="0" role="region" aria-label="Financing observations"></div>`;
  $("#fund-currency").value = currencies.includes(fundingFilters.currency) ? fundingFilters.currency : "";
  $("#fund-type").value = types.includes(fundingFilters.type) ? fundingFilters.type : "";
  $("#fund-currency").onchange = () => renderFundingRows(rows);
  $("#fund-type").onchange = () => renderFundingRows(rows);
  renderFundingRows(rows);
}
const mapColors = { site: "#a5d7bd", plant: "#ffac77", cluster: "#e7d9bf", background: "#142431" };
function mapMarkerShape(shape, x, y, size) {
  if (shape === "square")
    return `<rect x="${x - size}" y="${y - size}" width="${size * 2}" height="${size * 2}" rx="1"/>`;
  if (shape === "diamond" || shape === "outlined_diamond")
    return `<path d="M${x} ${y - size - 2}l${size + 2} ${size + 2}-${size + 2} ${size + 2}-${size + 2}-${size + 2}Z"/>`;
  if (shape === "hexagon")
    return `<path d="M${x - size} ${y}l${size / 2}-${size}h${size}l${size / 2} ${size}-${size / 2} ${size}h-${size}Z"/>`;
  return `<circle cx="${x}" cy="${y}" r="${size}"/>`;
}
function mapLegend(sites) {
  const counts = mapSiteCounts(sites);
  const item = (label, shape, color, { hollow = false, dashed = false, number = "", category = "" } = {}) => {
    const count = category ? counts[category] : null;
    return `<span${category ? ` data-map-category="${category}"` : ""}${count === 0 ? ' class="map-key-empty"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="${hollow ? mapColors.background : color}" stroke="${color}" stroke-width="1.5" ${dashed ? 'stroke-dasharray="3 2"' : ""}>${mapMarkerShape(shape, 12, 12, number ? 10 : 7)}</g>${number ? `<text x="12" y="12" dy=".35em" text-anchor="middle" fill="#122e27" font-size="12">${number}</text>` : ""}</svg><span>${label}${count !== null ? ` <b class="map-key-count">(${count})</b>` : ""}</span></span>`;
  };
  return `<div class="map-key" aria-label="Map legend"><div class="map-key-items">${item("Headquarters / office", "circle", mapColors.site, { category: "circle" })}${item("Experiment / research", "square", mapColors.site, { category: "square" })}${item("Proposed plant", "diamond", mapColors.plant, { hollow: true, category: "diamond" })}${item("Enabling facility", "hexagon", mapColors.site, { category: "hexagon" })}${item("Nearby site records", "circle", mapColors.cluster, { number: "3" })}${item("Planned / under construction", "circle", mapColors.site, { hollow: true, dashed: true, category: "planned" })}</div><p class="map-key-note">Counts reflect mapped site records matching the filters. Planned / under construction is a subset of the facility types.</p></div>`;
}
let mapSites = [],
  mapClusters = [];
const mapView = initialMapView();
let mapController, mapSelectionKey = "";
function sites(entities) {
  mapController?.dispose();
  mapSites = selectedSites(data.sites, entities, $("#filter-country").value);
  const visible = mapSites.filter(isMappedSite);
  const grid =
    [-120, -60, 0, 60, 120]
      .map(
        (l) =>
          `<line x1="${(l + 180) * 2.5}" x2="${(l + 180) * 2.5}" y1="30" y2="400" stroke="#29404e" stroke-width=".5"/>`,
      )
      .join("") +
    [-60, -30, 0, 30, 60]
      .map(
        (l) =>
          `<line x1="0" x2="900" y1="${(90 - l) * 2.5}" y2="${(90 - l) * 2.5}" stroke="#29404e" stroke-width=".5"/>`,
      )
      .join("");
  function renderMarkers(zoom, markerScale) {
    mapClusters = clusterMapSites(visible, markerScale);
    $("#map-markers").innerHTML = mapClusters
    .map((cluster, i) => {
      const s = cluster[0],
        x =
          cluster.reduce((a, s) => a + (s.longitude + 180) * 2.5, 0) /
          cluster.length,
        y =
          cluster.reduce((a, s) => a + (90 - s.latitude) * 2.5, 0) /
          cluster.length,
        shape = cluster.length > 1 ? "circle" : s.marker_shape,
        color =
          cluster.length > 1
            ? mapColors.cluster
            : shape === "outlined_diamond" || s.role.toLowerCase().includes("plant")
              ? mapColors.plant
              : mapColors.site,
        size = cluster.length > 1 ? 10 : 6;
      const icon = mapMarkerShape(shape, 0, 0, size);
      return `<g class="map-marker" data-cluster="${i}" data-x="${x}" data-y="${y}" transform="translate(${x} ${y}) scale(${markerScale})" tabindex="0" role="button" aria-label="${esc(cluster.length > 1 ? cluster.length + " site records; zoom in to explore locations" : s.name + "; " + human(s.role) + "; " + s.status)}" fill="${shape.includes("diamond") && cluster.length === 1 ? mapColors.background : color}" stroke="${color}" stroke-width="1.4" ${cluster.length === 1 && isPlannedSite(s) ? 'stroke-dasharray="2 1"' : ""}><circle r="12" fill="transparent" stroke="none"/>${icon}${cluster.length > 1 ? `<text y="0" dy=".35em" text-anchor="middle" fill="#122e27" stroke="none" font-size="11">${cluster.length}</text>` : ""}</g>`;
    })
    .join("");
  }
  $("#atlas-content").innerHTML =
    `<p class="site-note">${mapSites.length} site records for ${entities.length} organizations. Positions are approximate city or area centers.${mapSites.length > visible.length ? ` ${mapSites.length - visible.length} unmapped.` : ""}</p><div class="world-map">${mapLegend(visible)}<div class="map-toolbar"><p id="map-help">Drag to pan · select a cluster to zoom<span>Pinch or Ctrl/⌘ + scroll to zoom · double-click to zoom in</span><span>Arrow keys to pan; Home to reset</span></p><div class="map-controls" role="group" aria-label="Map navigation"><button type="button" data-map-zoom="out" aria-label="Zoom out on map" aria-controls="site-map">−</button><output class="map-zoom-level" aria-label="Map zoom level" aria-live="polite">1×</output><button type="button" data-map-zoom="in" aria-label="Zoom in on map" aria-controls="site-map">+</button><button type="button" data-map-reset aria-controls="site-map">Reset view</button></div></div><svg class="map-canvas" id="site-map" viewBox="0 25 900 390" tabindex="0" role="group" aria-describedby="map-help" aria-label="Fusion sites, interactive world map. An equivalent site list follows.">${grid}<path id="map-outline" d="${world?.path || ""}" fill="#344b56" stroke="#506772" stroke-width=".4" vector-effect="non-scaling-stroke"/><g id="map-markers"></g></svg><div class="map-popup" id="map-popup" aria-live="polite">${visible.length ? "Select a pin or cluster to inspect sites" : "No mapped sites match these filters"}</div><p class="quiet">Map outline: <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth · public domain</a>. Site positions: research snapshot.</p></div><details class="site-list-disclosure"><summary>Browse all ${mapSites.length} site records as a list</summary><div class="site-list" id="site-list">${mapSites.map(siteRow).join("")}</div></details>`;
  mapController = mountMapViewport($(".world-map"), mapView, renderMarkers, visible);
  const selectionKey = visible.map(s => s.id).join(",");
  if (selectionKey !== mapSelectionKey) {
    mapSelectionKey = selectionKey;
    mapController.focusSites(visible);
  }
  $("#result-count").textContent =
    `${mapSites.length} site records · ${entities.length} organizations`;
}
function siteRow(s) {
  return `<article class="site-row" data-site-row="${s.id}"><button data-site="${s.id}">${esc(s.name)}</button><p>${esc(human(s.role))} · ${esc(s.status)}</p><p>${esc(s.place || "Location not selected")}</p><p>${s.latitude === null ? "Coordinates not established" : `Approximate: ${s.latitude.toFixed(2)}°, ${s.longitude.toFixed(2)}°`}</p>${citations(s.sourceIds)}</article>`;
}
function selectCluster(i) {
  const sites = mapClusters[i];
  if (!sites?.length) return;
  // Zoom can replace the selected marker; keep keyboard focus on the map.
  $("#site-map").focus({ preventScroll: true });
  mapController?.focusSites(sites, { onlyZoomIn: true });
  const colocated = sites.length > 1 && sites.every(s => s.latitude === sites[0].latitude && s.longitude === sites[0].longitude);
  $("#map-popup").innerHTML = (colocated ? '<p>These records share the same approximate map position. Choose a site for details.</p>' : "") + sites
    .map((s) => `<button data-site="${s.id}">${esc(s.name)}</button>`)
    .join(" ");
  $$("[data-site-row]").forEach((r) =>
    r.classList.toggle(
      "selected",
      sites.some((s) => s.id === r.dataset.siteRow),
    ),
  );
  const first = $(`[data-site-row="${sites[0].id}"]`);
  const list = $("#site-list");
  if (first && list?.closest("details")?.open)
    list.scrollTop = first.offsetTop - list.offsetTop;
}
function tray() {
  const list = [...comparison].map((id) => entityMap.get(id)).filter(Boolean);
  $("#comparison-tray").hidden = !list.length;
  $("#comparison-tray").innerHTML =
    `<span>${list.length}/3 selected · ${list.map((e) => esc(e.name)).join(" · ")}</span><span><button data-open="comparison">Compare evidence ↗</button> <button id="clear-compare">Clear</button></span>`;
  updateURL({ compare: list.map((e) => e.id).join(",") });
}
function entityDetail(id) {
  const e = entityMap?.get(id);
  if (!e) return;
  const m = machineId(e);
  const configuration = approaches.find((a) => a.id === m);
  const options = getEntityReactorOptions(e);
  updateURL({ entity: e.id });
  modal(
    "ORGANIZATION FIELD NOTES",
    `<div class="detail-meta">${esc(human(e.role))} · snapshot 22 Oct 2026</div>
    <h2>${esc(e.name)}</h2>
    ${configuration ? `<p class="entity-reactor-type"><span>Reactor type</span><strong>${esc(configuration.name)}</strong></p>` : ""}
    <p>${esc(e.displaySummary || e.summary)}</p>
    ${m ? '<section class="company-reactor"><div class="reactor-slot" id="entity-reactor"></div></section>' : infrastructure(e)}
    ${configuration ? `<h3>${esc(configuration.name)}</h3><p>${esc(configuration.description)}</p>` : ""}
    ${e.mechanism ? `<h3>How it works</h3><p>${esc(e.mechanism)}</p>` : ""}
    ${configuration ? `<button data-goto-machine="${m}" data-fast="${!!options?.fastIgnition}">Explore the reactor family in 3D →</button>` : ""}
    ${fuelDetails(e)}
    <h3>Evidence ledger</h3>
    ${e.claims.map((c) => `<div class="ledger">${evidenceLabels(c)}<p>${esc(c.displayText || c.text)}</p>${c.date ? `<p class="detail-meta">${esc(c.dateRole)}: ${esc(c.date)}</p>` : ""}${citations(c.sourceIds)}</div>`).join("")}
    <h3>Locations</h3>
    ${e.locations.map((s) => `<div class="ledger"><h4>${esc(s.name)}</h4><p>${esc(human(s.role))} · ${esc(s.status)}<br>${esc(s.place || "Site not selected")}</p>${citations(s.sourceIds)}</div>`).join("")}
    <h3>Financing</h3>
    ${financingSummary(e)}
    ${e.funding.map((f) => `<div class="ledger"><b>${esc(f.amountLabel)} · ${esc(financingType(f))}</b><p>${esc(f.date || "Undated")} · ${esc(f.displayScope || f.scope)}</p>${citations(f.sourceIds)}</div>`).join("")}
    ${e.assessment.length ? "<h3>Assessment · what remains</h3>" : ""}
    ${e.assessment.map((a) => `<div class="ledger"><p>${esc(a.displayText || a.text)}</p>${citations(a.sourceIds)}</div>`).join("")}
    ${e.role !== "public" ? '<p class="quiet">Company announcements are attributed, and future targets are listed separately from measured results.</p>' : ""}`,
  );
  if (m) mountReactor($("#entity-reactor"), options?.id || m, options || {});
}
function comparisonRecord(claim) {
  return `<div class="comparison-record">${evidenceLabels(claim)}<p>${esc(claim.displayText || claim.text)}</p>${claim.date ? `<p class="comparison-date">${esc(claim.dateRole)}: ${esc(claim.date)}</p>` : ""}<details class="comparison-sources"><summary>Sources</summary>${citations(claim.sourceIds)}</details></div>`;
}
function comparisonRow(list, title, answer, { expandable = false, open = false, note = "" } = {}) {
  const heading = `<h3>${esc(title)}</h3>`;
  const cells = `<div class="comparison-answers">${list.map(e => `<article class="comparison-answer"><h4>${esc(e.name)}</h4>${answer(e)}</article>`).join("")}</div>`;
  return expandable
    ? `<details class="comparison-question" ${open ? "open" : ""}><summary>${heading}</summary>${note ? `<p class="comparison-note">${esc(note)}</p>` : ""}${cells}</details>`
    : `<section class="comparison-question">${heading}${note ? `<p class="comparison-note">${esc(note)}</p>` : ""}${cells}</section>`;
}
function comparisonFuel(e) {
  const contexts = e.fuel_contexts;
  const fuel = contexts ? Object.entries(contexts).filter(([key, value]) => value.status !== "not_established")
    .map(([key, value]) => `<p><strong>${{experimental:"Experiment",planned_research:"Planned research",commercial:"Commercial use"}[key]}:</strong> ${esc(value.text)}</p>`).join("")
    : `<p><strong>Experiment:</strong> ${esc(e.displayExperimentalFuel || e.experimentalFuel || "Not specified")}</p><p><strong>Intended plant fuel:</strong> ${esc(e.intendedFuel || "Not specified")}</p>`;
  return `<p><strong>${esc(e.approach)}</strong></p>${fuel}<button data-entity="${e.id}">Full field notes ↗</button>`;
}
function comparisonTarget(e, column) {
  const claims = comparisonClaims(e, column);
  if (claims.length) return claims.map(comparisonRecord).join("");
  if (column === 2 && e.canonicalId === "best") return `<p>${esc(e.fuel_contexts.planned_research.text)} No dated electricity target is included.</p>${citations(e.fuel_contexts.planned_research.source_ids)}`;
  if (column === 2 && (e.role === "public" || e.role === "supplier")) return '<p class="comparison-empty">Not a commercial power-plant program</p>';
  return `<p class="comparison-empty">${column === 1 ? "No separate technical milestone listed" : "No dated electricity or pilot-plant target listed"}</p>`;
}
function compareDetail(fundingView = false) {
  const list = [...comparison].map((id) => entityMap.get(id)).filter(Boolean);
  if (!list.length) return;
  const themes = data.riskThemes.filter(theme => list.some(e => {
    const { notes, context } = comparisonAssessment(e, theme.id, data.approachRiskProfiles.profiles);
    return notes.length || context;
  }));
  const row = (title, answer, options) => comparisonRow(list, title, answer, options);
  const evidence = () =>
    row("Approach and fuel", comparisonFuel) +
    row("Selected evidence", e => comparisonClaims(e, 0).map(comparisonRecord).join("") || '<p class="comparison-empty">No experimental result included</p>', { note: "Selected for relevance rather than recency: a component test, design study, and fusion result establish different things" }) +
    row("Next technical milestone", e => comparisonTarget(e, 1)) +
    row("Electricity or pilot-plant target", e => comparisonTarget(e, 2), { note: "Announced plans, not achieved output or confirmed grid dates" }) +
    (themes.length ? `<p class="comparison-context-note">Organization-specific notes appear alongside broader challenges shared by each approach</p>` : "") +
    themes.map(theme => row(theme.displayQuestion || theme.question, e => {
      const { notes, context } = comparisonAssessment(e, theme.id, data.approachRiskProfiles.profiles);
      const specific = notes.map(a => `<p class="comparison-scope">Organization-specific assessment</p><p>${esc(a.displayText || a.text)}</p><details class="comparison-sources"><summary>Sources</summary>${citations(a.sourceIds)}</details>`).join("");
      const general = context ? `<p class="comparison-scope">Approach-level context · ${esc(e.approach)}</p><p>${esc(context.interpretation)}</p><details class="comparison-sources"><summary>Sources</summary>${citations(context.source_ids)}</details>` : "";
      return specific + (specific && general ? `<details class="comparison-more"><summary>Challenge shared by this approach</summary>${general}</details>` : general) || '<p class="comparison-empty">No facility-specific note</p>';
    }, { expandable: true, open: ["electrical_balance", "fuel_cycle"].includes(theme.id) })).join("") +
    row("All included records", e => e.claims.map(comparisonRecord).join("") || '<p>No records included</p>', { expandable: true });
  const financing = () => row("Reported financing", financingSummary, { note: "Figures keep their original currencies and scope; cumulative totals, commitments, and cash balances are not interchangeable" }) +
    row("Financing ledger", e => e.funding.map(f => `<div class="comparison-record"><p><strong>${esc(f.amountLabel)} · ${esc(financingType(f))}</strong></p><p>${esc(f.date)} · ${esc(f.displayScope || f.scope)}</p>${citations(f.sourceIds)}</div>`).join("") || '<p>No financing observations included</p>', { expandable: true });
  modal("COMPARE BY QUESTION", `<div class="comparison" style="--columns:${list.length}"><h2>Compare the evidence</h2><div class="segmented"><button data-compare-view="evidence" aria-pressed="${!fundingView}" class="${!fundingView ? "active" : ""}">Evidence and remaining questions</button><button data-compare-view="funding" aria-pressed="${fundingView}" class="${fundingView ? "active" : ""}">Financing observations</button></div>${fundingView ? financing() : evidence()}</div>`);
}
function showSourceNotes(contents) {
  sourceFocus = document.activeElement;
  $("#source-content").innerHTML = contents;
  $("#close-source").textContent = $("#detail-dialog").open
    ? "Back to details ×"
    : "Close ×";
  $("#source-dialog").showModal();
  $("#source-dialog").scrollTop = 0;
  $("#close-source").focus();
}
function sourceMetadata(s) {
  return `<p>${esc(s.publisher)}</p><p>Published: ${esc(s.published || "Undated live page")}<br>Source last reviewed: ${esc(s.reviewed || "2026-10-22")}</p>${s.note ? `<p>${esc(s.note)}</p>` : ""}`;
}
function sourceDetail(id) {
  const s = sourceMap?.get(id);
  if (!s) return;
  showSourceNotes(`<div class="detail-meta">Reference ${sourceNumbers.get(id)} · ${esc(sourceTypeLabel(s))}</div>
    <h2 id="source-title">${esc(s.title)}</h2>${sourceMetadata(s)}
    <p><a href="${esc(s.url)}" target="_blank" rel="noopener">Open the original source ↗</a></p>`);
}
let showAllSources = false;
function sourceList() {
  if (!data) return;
  const previewCount = 8;
  const q = $("#source-search").value.trim().toLowerCase();
  const items = data.sources.filter((s) =>
    [s.id, s.title, s.publisher, s.type].join(" ").toLowerCase().includes(q),
  );
  $("#source-list").innerHTML =
    `<p class="quiet" role="status">${items.length}${q ? " matching" : ""} ${items.length === 1 ? "source" : "sources"}${items.length > previewCount && !showAllSources ? ` · showing the first ${previewCount}` : ""}</p>` +
    items
      .slice(0, showAllSources ? items.length : previewCount)
      .map(
        (s) =>
          `<article class="source-row" id="source-${s.id}"><span class="source-meta">[${sourceNumbers.get(s.id)}] ${esc(s.publisher)}</span><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a> <button data-source="${s.id}" aria-label="Source notes: ${esc(s.title)}">Notes</button></article>`,
      )
      .join("") +
    (items.length > previewCount
      ? `<button id="show-all-sources">${showAllSources ? "Show fewer sources" : "Show all " + items.length + " sources ↓"}</button>`
      : "");
}
function highlightAtlasView() {
  $$("[data-view]").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
    b.setAttribute("aria-pressed", b.dataset.view === view);
  });
}
function riskQuestions() {
  const dimensions = new Map(data.risks.map((r) => [r.id, r]));
  const topics = data.riskThemes.map((t, i) => {
    const checks = t.dimension_ids
      .map((id) => dimensions.get(id))
      .filter(Boolean);
    const story = engineeringPanels[t.id];
    const sourceIds = [...new Set([...story.sourceIds, ...checks.flatMap(r => r.sourceIds)])];
    const toggleId = `risk-toggle-${t.id}`;
    const panelId = `risk-panel-${t.id}`;
    return `<h3 class="risk-heading" style="--risk-column:${(i % 2) + 1}"><button class="risk-toggle" id="${toggleId}" data-risk-toggle="${t.id}" aria-expanded="false" aria-controls="${panelId}"><span class="number">${String(i + 1).padStart(2, "0")}</span><span>${esc(t.label)}</span></button></h3>
      <section class="risk-panel" id="${panelId}" aria-labelledby="${toggleId}" hidden>
        <div class="engineering-story engineering-${story.layout}">
          <div class="engineering-copy"><h4>${esc(story.title)}</h4><p class="engineering-lead">${esc(story.lead)}</p>${story.paragraphs.map(p => `<p>${esc(p)}</p>`).join("")}${story.note ? `<p class="engineering-point">${esc(story.note)}</p>` : ""}</div>
          ${engineeringDiagram(t.id)}
        </div>
        <details class="engineering-proof"><summary>What would demonstrate progress?</summary>${checks.map(r => `<div class="risk-check"><h5>${esc(r.name)}</h5><p>${esc(r.displayEvidenceNeeded || r.evidenceNeeded)}</p></div>`).join("")}</details>
        <details class="risk-references"><summary>Sources · ${sourceIds.length}</summary><div class="citation">${citations(sourceIds)}</div></details>
      </section>`;
  });
  $("#risk-questions").innerHTML = topics
    .reduce((rows, topic, i) => {
      if (i % 2 === 0) rows.push([]);
      rows.at(-1).push(topic);
      return rows;
    }, [])
    .map((row) => `<div class="risk-group">${row.join("")}</div>`)
    .join("");
}
function toggleRisk(button) {
  const opening = button.getAttribute("aria-expanded") !== "true";
  const top = button.getBoundingClientRect().top;
  $$(".risk-toggle").forEach((b) => {
    const active = b === button && opening;
    b.setAttribute("aria-expanded", String(active));
    document.getElementById(b.getAttribute("aria-controls")).hidden = !active;
  });
  // Keep the activated heading in place when a panel above it closes.
  const shift = button.getBoundingClientRect().top - top;
  if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  markChapter();
}

const milestoneDateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function milestoneDate(h) {
  const prefix = { "publication date": "Published ", "reported at": "Reported ", "target window": "Target " }[h.dateRole] || "";
  const date = h.timing.precision === "day" ? milestoneDateFormat.format(new Date(h.date)) : h.date;
  return `${prefix}${date}`;
}
function milestoneHeader(h, date, title = h.title) {
  return `<div class="milestone-date"><time datetime="${esc(h.date)}">${esc(date)}</time>
    <button class="source-info" data-milestone="${esc(h.id)}" aria-label="Details and sources for ${esc(title)}" aria-haspopup="dialog">ⓘ</button></div>`;
}
function milestoneDetails(id) {
  const h = data.history.find(event => event.id === id);
  if (!h) return;
  const sources = h.sourceIds.map(sourceId => {
    const s = sourceMap.get(sourceId);
    return `<section class="ledger"><div class="detail-meta">Reference ${sourceNumbers.get(sourceId)} · ${esc(sourceTypeLabel(s))}</div>
      <p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a></p>${sourceMetadata(s)}</section>`;
  }).join("");
  showSourceNotes(`<div class="detail-meta">${esc(milestoneDate(h))}</div><h2 id="source-title">${esc(h.title)}</h2>
    <p>${esc(h.displayText || h.text)}</p>${sources}`);
}
function historyDetail() {
  const firstTarget = data.history.find(h => /target/i.test(h.category));
  const events = data.history.map(h => {
    const divider = h === firstTarget ? '<h3 class="snapshot-divider">Snapshot · 22 October 2026</h3><p class="quiet">ANNOUNCED PLANS · No achievement implied</p>' : "";
    return `${divider}<article class="history-event ${/target/i.test(h.category) ? "planned" : ""}">
      ${milestoneHeader(h, milestoneDate(h))}<h4>${esc(h.title)}</h4>${badge(h.category)}<p>${esc(h.displayText || h.text)}</p></article>`;
  }).join("");
  modal(
    "SELECTED HISTORY",
    `<h2>Fusion research timeline</h2><div style="margin-top:30px">${events}</div>`,
  );
}
function glossaryDetail() {
  modal(
    "FUSION GLOSSARY",
    `<h2>Terms used in this guide</h2><div class="glossary-grid">${data.glossary.map((g) => {
      const copy = glossaryCopy[g.id];
      return `<article class="ledger"><h3>${esc(g.term)}</h3><p>${esc(copy?.definition || g.definition)}</p><p class="quiet"><strong>${esc(copy?.noteLabel || "Not to be confused with:")}</strong> ${esc(copy?.note || g.distinction)}</p>${citations(g.sourceIds)}</article>`;
    }).join("")}</div>`,
  );
}
function fuelDetail() {
  const fuelNames = {
    "D-T": "deuterium–tritium",
    "D-D": "deuterium–deuterium",
    "D-He3": "deuterium–helium-3",
    "p-B11": "proton–boron-11",
  };
  modal(
    "FUEL CHOICES",
    `<h2>Fusion fuels</h2><div class="fuel-grid">${data.fuels.map((f) => `<article><h3>${esc(f.name)}${fuelNames[f.name] ? ` <span class="fuel-name">(${esc(fuelNames[f.name])})</span>` : ""}</h3><p><strong>${esc(f.label)}</strong></p><p>${esc(f.benefits)}</p><p><strong>The difficulty:</strong> ${esc(f.challenges)}</p>${citations(f.sourceIds)}</article>`).join("")}</div>`,
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,[data-cluster],a[data-goto-machine],.hero-explore");
  if (!b) return;
  if (b.dataset.gotoMachine || b.matches(".hero-explore")) {
    // Preserve ordinary link behavior for a new tab or window.
    if (b.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    e.preventDefault();
    const picker = $("#approach-select");
    if ($("#detail-dialog").open) {
      lastFocus = picker;
      $("#detail-dialog").close();
    }
    // Only the illustration and profile links specify a particular machine.
    if (b.dataset.gotoMachine) {
      fastIgnition = b.dataset.fast === "true";
      selectMachine(b.dataset.gotoMachine);
    }
    setMachineMode("cutaway");
    // A repeat visit may already have #machines in the URL. Always position
    // the actual controls and model below the sticky chapter bar.
    if (location.hash !== "#machines") history.pushState(null, "", "#machines");
    picker.focus({ preventScroll: true });
    const top = scrollY + $(".machine-picker").getBoundingClientRect().top;
    window.scrollTo({ top: top - $(".site-header").getBoundingClientRect().bottom - 12, behavior: "instant" });
    return;
  }
  if (b.dataset.lesson) {
    scenario = { ...learningScenarios[b.dataset.lesson] };
    calcControls();
  }
  if (b.dataset.tableSort) {
    if (b.disabled) return;
    const table = b.dataset.tableSort, key = b.dataset.sortKey;
    const state = tableSort[table];
    state.direction = state.key === key && state.direction === "ascending" ? "descending" : "ascending";
    state.key = key;
    const scroller = b.closest(".table-scroll"), scrollLeft = scroller.scrollLeft;
    if (table === "funding") renderFundingRows(fundingRows(selectedEntities()));
    else evidenceTable(selectedEntities());
    const replacement = $(`[data-table-sort="${table}"][data-sort-key="${key}"]`);
    replacement.closest(".table-scroll").scrollLeft = scrollLeft;
    replacement.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.riskToggle) toggleRisk(b);
  if (b.dataset.configStep) {
    const select = document.getElementById(b.dataset.select);
    const nextIndex = select.selectedIndex + Number(b.dataset.configStep);
    if (b.disabled || nextIndex < 0 || nextIndex >= select.options.length) return;
    select.selectedIndex = nextIndex;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (b.dataset.reaction !== undefined) {
    stopReaction();
    reactionStage = +b.dataset.reaction;
    reaction();
  }
  if (b.dataset.machineMode) {
    setMachineMode(b.dataset.machineMode);
  }
  if (b.dataset.machineStage !== undefined) {
    stopMachine();
    machineStage = +b.dataset.machineStage;
    machine();
  }
  if (b.dataset.boundary !== undefined) {
    boundary = +b.dataset.boundary;
    boundaries();
  }
  if (b.dataset.mode) {
    scenario = { ...defaults[b.dataset.mode] };
    calcControls();
  }
  if (b.dataset.approachFilter) {
    $("#atlas-search").value = "";
    ["fuel", "country", "evidence"].forEach(
      (key) => ($("#filter-" + key).value = ""),
    );
    selectAtlasConfiguration(b.dataset.approachFilter);
    $("#filter-role").value = "developer";
    $("#atlas-more-filters").open = true;
    view = "cards";
    atlas();
    $(".atlas-controls").scrollIntoView({
      block: "start",
      behavior: reduced ? "instant" : "smooth",
    });
  }
  if (b.dataset.view) {
    view = b.dataset.view;
    atlas();
  }
  if (b.dataset.infraIndex !== undefined) {
    const c = getInfrastructureContent(entityMap.get(b.dataset.infraEntity)),
      root = b.closest(".infrastructure-visual");
    root.querySelector(".infrastructure-detail").textContent =
      c.stages[+b.dataset.infraIndex].text;
    root.querySelectorAll("[data-infra-index]").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-pressed", x === b);
    });
  }
  if (b.dataset.entity) entityDetail(b.dataset.entity);
  if (b.dataset.source) sourceDetail(b.dataset.source);
  if (b.dataset.milestone) milestoneDetails(b.dataset.milestone);
  if (b.dataset.open === "diagram") {
    const a = approaches.find((a) => a.id === approach);
    modal(
      "MECHANISM DETAIL",
      `<h2>${esc(a.name)}</h2><div class="expanded-cycle">${renderMachine(a.id, machineStage, { fastIgnition })}</div><h3>${esc(a.stages[machineStage].title)}</h3><p>${esc(a.stages[machineStage].text)}</p>${citations(getReactorContent(a.id, { fastIgnition }).sourceIds)}`,
    );
  }
  if (b.dataset.open === "hero-diagram") {
    modal(
      "TOKAMAK CUTAWAY",
      `<h2>How a tokamak holds plasma</h2>
      <div class="expanded-cycle expanded-overview">
        ${renderMachine("tokamak", 3, { fieldOverview: true })}
        <img src="./assets/tokamak.svg?v=185504f1" width="640" height="404" alt="Cutaway of a tokamak with a ring of orange plasma around a vertical copper solenoid."/>
      </div>
      <p>The vessel and some coils are omitted to show the plasma. The dimensions and field lines are illustrative.</p>
      <dl class="overview-key">
        <div><dt>Orange ring · Plasma</dt><dd>External heating gives the fuel enough energy for some nuclei to fuse.</dd></div>
        <div><dt>Blue lines · Magnetic field</dt><dd>Charged particles spiral along twisting field lines, helping keep the hot plasma away from the walls.</dd></div>
        <div><dt>Outer loops · Toroidal field coils</dt><dd>These magnets produce a field that runs the long way around the ring.</dd></div>
        <div><dt>Copper column · Central solenoid</dt><dd>A changing magnetic field induces current in the plasma. That current adds the twist to the field.</dd></div>
        <div><dt>Green ring · Divertor</dt><dd>Heat and particles leaving the plasma edge reach specially cooled targets below it.</dd></div>
      </dl>
      <button data-goto-machine="tokamak">Open the tokamak in 3D →</button>`,
    );
  }
  if (b.dataset.open === "glossary" && data) glossaryDetail();
  if (b.dataset.open === "fuels" && data) fuelDetail();
  if (b.dataset.open === "history" && data) historyDetail();
  if (b.dataset.open === "comparison") compareDetail();
  if (b.dataset.compareView) {
    compareDetail(b.dataset.compareView === "funding");
    $(`[data-compare-view="${b.dataset.compareView}"]`).focus({ preventScroll: true });
  }
  if (b.id === "show-all-cards") {
    const firstAdded = $$(".entity-card").length;
    showAllCards = !showAllCards;
    atlas();
    if (showAllCards) $$(".entity-card")[firstAdded]?.querySelector("[data-entity]").focus();
  }
  if (b.id === "show-all-sources") {
    showAllSources = !showAllSources;
    sourceList();
    $("#show-all-sources")?.focus({ preventScroll: true });
  }
  if (b.id === "clear-compare") {
    comparison.clear();
    atlas();
  }
  if (b.dataset.cluster !== undefined) selectCluster(+b.dataset.cluster);
  if (b.dataset.site) {
    const s = data.sites.find((s) => s.id === b.dataset.site);
    modal(
      "SITE FIELD NOTES",
      `<h2>${esc(s.name)}</h2><p>${esc(human(s.role))} · ${esc(s.status)}</p><p>${esc(s.place || "Location not selected")}</p><p>${s.latitude === null ? "No coordinates listed" : `Approximate area center: ${s.latitude.toFixed(2)}°, ${s.longitude.toFixed(2)}°`}</p>${citations(s.sourceIds)}<p><button data-entity="${s.entityId}">Open organization notes ↗</button></p>`,
    );
  }
});
document.addEventListener("keydown", (e) => {
  if (
    (e.key === "Enter" || e.key === " ") &&
    e.target.matches("[data-cluster]")
  ) {
    e.preventDefault();
    selectCluster(+e.target.dataset.cluster);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.dataset.compare) {
    const id = e.target.dataset.compare;
    if (e.target.checked) {
      if (comparison.size >= 3) {
        e.target.checked = false;
        toast("Choose up to three organizations");
        return;
      }
      comparison.add(id);
    } else comparison.delete(id);
    tray();
  }
});
$("#atlas-search").oninput = atlas;
$("#filter-family").onchange = () => {
  refreshConfigurationFilter("");
  atlas();
};
$("#filter-configuration").onchange = () => {
  if ($("#filter-configuration").value) selectAtlasConfiguration($("#filter-configuration").value);
  atlas();
};
["fuel", "role", "country", "evidence"].forEach(
  (k) => ($("#filter-" + k).onchange = atlas),
);
$("#clear-filters").onclick = () => {
  fundingFilters.currency = "";
  fundingFilters.type = "";
  if (tableSort.funding.key === "amount") tableSort.funding.key = "";
  $("#atlas-search").value = "";
  $("#filter-family").value = "";
  refreshConfigurationFilter("");
  ["fuel", "role", "country", "evidence"].forEach(
    (k) => ($("#filter-" + k).value = ""),
  );
  atlas();
};
$("#source-search").oninput = () => {
  showAllSources = false;
  sourceList();
};
async function init() {
  highlightAtlasView();
  const initialHash = location.hash;
  const anchorListeners = new AbortController();
  let readerHasNavigated = false;
  for (const event of [
    "pointerdown",
    "wheel",
    "touchstart",
    "keydown",
    "hashchange",
  ])
    addEventListener(event, () => (readerHasNavigated = true), {
      passive: true,
      signal: anchorListeners.signal,
    });
  reaction();
  boundaries();
  const options = groupedDesignOptions(approaches);
  $("#approach-select").innerHTML = options;
  machine();
  calcControls();
  try {
    const response = await fetch("./data.json?v=e9ff1244", { cache: "no-cache" });
    if (!response.ok) throw Error("Dataset failed to load");
    data = await response.json();
    sourceMap = new Map(data.sources.map((s) => [s.id, s]));
    sourceNumbers = new Map(data.sources.map((s, i) => [s.id, i + 1]));
    entityMap = new Map(data.entities.map((e) => [e.id, e]));
    const initialFunding = readFundingState(params, fundingRows(data.entities));
    Object.assign(fundingFilters, initialFunding.filters);
    Object.assign(tableSort.funding, initialFunding.sort);
    comparison = new Set(
      [...comparison]
        .map((id) =>
          entityMap.has(id)
            ? id
            : data.entities.find((e) => e.canonicalId === id)?.id,
        )
        .filter(Boolean)
        .slice(0, 3),
    );
    $("#atlas-stats").innerHTML =
      `<span><b>${data.entities.filter((e) => e.role !== "public").length}</b>companies & suppliers</span><span><b>${data.entities.filter((e) => e.role === "public").length}</b>public programs</span><span><b>${data.sources.length}</b>sources</span>`;
    atlasConfigurations = [
      ...new Map(data.entities.filter(e => e.approachId).map(e => [e.approachId, {
        id: e.approachId,
        name: approaches.find(a => a.id === machineId(e))?.name || e.approach,
        family: atlasFamilyId(e.family),
      }])).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));
    $("#filter-family").innerHTML = '<option value="">All families</option>' +
      atlasFamilies.map(f => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join("");
    const initialFilters = readApproachFilters(params, atlasConfigurations);
    $("#filter-family").value = initialFilters.family;
    refreshConfigurationFilter(initialFilters.configuration);
    approachOverview();
    $("#filter-country").innerHTML += [
      ...new Set(data.sites.map((s) => s.country).filter(Boolean)),
    ]
      .sort()
      .map((v) => `<option>${esc(v)}</option>`)
      .join("");
    $("#filter-evidence").innerHTML += [
      ...new Set(data.entities.flatMap((e) => e.claims.map((c) => c.category))),
    ]
      .sort()
      .map((v) => `<option>${esc(v)}</option>`)
      .join("");
    $("#atlas-search").value = params.get("q") || "";
    ["fuel", "role", "country", "evidence"].forEach(
      (k) => ($("#filter-" + k).value = params.get(k) || ""),
    );
    $("#atlas-more-filters").open = $$("#atlas-more-filters select").some(
      (s) => s.value,
    );
    $$("[data-cites]").forEach(
      (el) => (el.innerHTML = citations(el.dataset.cites.split(" "))),
    );
    machine();
    calcControls();
    records();
    atlas();
    riskQuestions();
    sourceList();
    // Map artwork is optional: a failed map download must not hide the atlas.
    fetch("./assets/world.json?v=e89ed706")
      .then((r) => (r.ok ? r.json() : null))
      .then((map) => {
        world = map;
        $("#map-outline")?.setAttribute("d", world?.path || "");
      })
      .catch(() => {});
    for (const mount of reactorMounts.values()) mount.view?.refreshSources();
    $("#history-milestones").innerHTML = [
      ["phy_history_1934", "Deuterium fusion in the lab"],
      ["phy_history_1957", "Lawson’s fusion criterion"],
      ["phy_history_1997", "Plasma gain of 0.67 at JET"],
      ["phy_history_2021", "NIF ignites its fuel"],
      ["phy_history_2022", "NIF passes target break-even"],
      ["phy_history_nif2025", "NIF’s target gain reaches 4.13"],
    ]
      .map(([id, title]) => {
        const h = data.history.find(event => event.id === id);
        return `<article>${milestoneHeader(h, h.date.slice(0, 4), title)}<h4>${esc(title)}</h4></article>`;
      })
      .join("");
    const eid = params.get("entity");
    if (eid)
      entityDetail(
        entityMap.has(eid)
          ? eid
          : data.entities.find((e) => e.canonicalId === eid)?.id,
      );
    // The atlas changes page height after the browser's first fragment jump.
    // Restore the requested chapter once its content and fonts are laid out,
    // unless the reader has already interacted or opened a profile.
    await document.fonts.ready;
    if (initialHash.length > 1 && !eid && !readerHasNavigated && initialHash === location.hash) {
      const target = document.getElementById(initialHash.slice(1));
      if (target?.matches("main > section[id]"))
        target.scrollIntoView({ behavior: "instant", block: "start" });
    }
  } catch (e) {
    console.error(e);
    $("#atlas-content").innerHTML =
      '<p>The dataset could not load. Reload this page, or <a href="./fusion_atlas.json?v=37f2fb1b">download the canonical dataset</a>.</p>';
  } finally {
    anchorListeners.abort();
  }
}
init();

// Link the electricity mix's segments and legend, including keyboard and touch.
const electricityMix = $(".electricity-mix");
const mixItems = $$(".electricity-mix [data-mix]");
const renewablesBreakdown = $("#renewables-breakdown");
let hoveredMix = null, focusedMix = null;
function highlightElectricityMix() {
  const active = hoveredMix || focusedMix;
  electricityMix.classList.toggle("is-highlighting", Boolean(active));
  for (const item of mixItems)
    item.classList.toggle("is-active", item.dataset.mix === active);
  renewablesBreakdown.hidden = active !== "renewables";
}
for (const item of mixItems) {
  item.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    hoveredMix = item.dataset.mix;
    highlightElectricityMix();
  });
  item.addEventListener("pointerleave", () => {
    // Keep the detail panel open while the pointer travels from its trigger.
    if (hoveredMix === "renewables") return;
    hoveredMix = null;
    highlightElectricityMix();
  });
  item.addEventListener("focus", () => {
    hoveredMix = null;
    focusedMix = item.dataset.mix;
    highlightElectricityMix();
  });
  item.addEventListener("blur", (event) => {
    focusedMix = renewablesBreakdown.contains(event.relatedTarget) ? "renewables" : null;
    highlightElectricityMix();
  });
  item.addEventListener("click", () => {
    hoveredMix = null;
    focusedMix = item.dataset.mix;
    mixItems.find((label) => label.matches("button") && label.dataset.mix === item.dataset.mix)
      ?.focus({ preventScroll: true });
    highlightElectricityMix();
  });
}
electricityMix.addEventListener("pointerleave", () => {
  hoveredMix = null;
  highlightElectricityMix();
});
renewablesBreakdown.addEventListener("focusin", () => {
  hoveredMix = null;
  focusedMix = "renewables";
  highlightElectricityMix();
});
renewablesBreakdown.addEventListener("focusout", (event) => {
  if (!renewablesBreakdown.contains(event.relatedTarget)) {
    focusedMix = null;
    highlightElectricityMix();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !renewablesBreakdown.hidden) {
    hoveredMix = focusedMix = null;
    highlightElectricityMix();
  }
});

// Keep reading position and motion predictable when a reader leaves a chapter.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopReaction();
    stopMachine();
  }
});
$(".machine-mode-tabs")?.addEventListener("keydown", (event) => {
  const tabs = $$("[data-machine-mode]");
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  let next = -1;
  if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
  else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = tabs.length - 1;
  if (next >= 0) {
    event.preventDefault();
    setMachineMode(tabs[next].dataset.machineMode, { focus: true });
  }
});
const chapterMotionObserver = new IntersectionObserver((entries) => {
  for (const e of entries)
    if (!e.isIntersecting) {
      if (e.target.id === "learn") stopReaction();
      if (e.target.id === "machines") stopMachine();
    }
});
chapterMotionObserver.observe($("#learn"));
chapterMotionObserver.observe($("#machines"));
let chapterFrame = 0;
function markChapter() {
  chapterFrame = 0;
  const sections = $$("main > section[id]");
  // A collapsed final chapter cannot scroll all the way to the header.
  const atEnd =
    scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  const current = atEnd
    ? sections.at(-1)?.id
    : sections
        .filter(
          (s) =>
            s.getBoundingClientRect().top <
            $(".site-header").getBoundingClientRect().bottom + 180,
        )
        .at(-1)?.id;
  const nav = $(".site-header nav");
  $$(".site-header nav a").forEach((a) => {
    if (a.hash === "#" + current) {
      const changed = a.getAttribute("aria-current") !== "location";
      a.setAttribute("aria-current", "location");
      // On phones the chapter strip scrolls sideways; keep the active chapter in view.
      if (changed && nav.scrollWidth > nav.clientWidth) {
        const linkBox = a.getBoundingClientRect();
        const left =
          nav.scrollLeft +
          linkBox.left -
          nav.getBoundingClientRect().left -
          (nav.clientWidth - linkBox.width) / 2;
        nav.scrollTo({
          left,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      }
    } else a.removeAttribute("aria-current");
  });
}
addEventListener(
  "scroll",
  () => {
    if (!chapterFrame) chapterFrame = requestAnimationFrame(markChapter);
  },
  { passive: true },
);
addEventListener("resize", markChapter);
$$(".sources-disclosure, .section-disclosure").forEach(section =>
  section.addEventListener("toggle", markChapter),
);
markChapter();
