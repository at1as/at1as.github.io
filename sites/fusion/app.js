import {
  nuclearMassU,
  massBeforeU,
  massDifferenceU,
} from "./reaction-physics.js?v=a1261bb9";
import { fuelPairDrawing, renderReaction } from "./reaction-diagrams.js?v=28ad48d6";
import { renderGainDiagram } from "./gain-diagram.js?v=530ca638";
import { mountPlasmaExperiment } from "./plasma-experiment.js?v=a8ca3590";
import { mountDensityScale, mountPhysicsHistory } from "./physics-history.js?v=637b774d";
import { renderSelfHeating } from "./self-heating.js?v=c3173970";
import {
  atlasFamilies, atlasFamilyId, atlasFamilyLabel, matchesApproach,
  readApproachFilters, claimSourceLabels, sourceTypeLabel,
} from "./atlas-metadata.js?v=25096282";
import { engineeringDiagram } from "./engineering-diagrams.js?v=2cdefa92";
import { engineeringPanels } from "./engineering-content.js?v=58f3c44b";
import { approaches, operatingStep, renderMachine } from "./diagrams.js?v=e236ee4c";
import { balance, defaults, readScenario, targetCost } from "./model.js?v=e68462d3";
import { fuelCopy, recordCopy, glossaryCopy } from "./reader-content.js?v=7ade9df4";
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
      const label = id === "COR_NIF_SHOTS" ? "Abu-Shawareb et al." : s.publisher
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
        const module = await import("./reactor-explorer.js?v=e3f0cb07");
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
    "Deuterium and tritium are isotopes of hydrogen. Both have one proton. The extra neutron makes tritium heavier. We can extract deuterium from seawater, but tritium is scarce. A D–T power plant would need to make its own.",
  ],
  [
    "Heat and confine the fuel",
    "The two positively charged nuclei repel each other. Most pairs scatter. Heating the fuel gives them a better chance of fusing, and packing them closer together makes them meet more often. If heat escapes too fast, fusion slows.",
  ],
  [
    "Release energy",
    "Deuterium and tritium fuse into a helium-4 nucleus and a free neutron. Both sides have two protons and three neutrons, but the products have less combined rest mass. The difference becomes kinetic energy (E = Δmc²). Mass is in atomic mass units (u) and energy in megaelectronvolts (MeV).",
  ],
  [
    "Capture the energy",
    "The charged helium nucleus heats the plasma. The neutron carries about 80% of the energy out into the surrounding blanket. There it deposits heat and can react with lithium to produce tritium, which the plant recovers as fuel.",
  ],
  [
    "Turn heat into electricity",
    "A coolant carries heat from the blanket to a boiler. This heat exchanger turns water in a separate circuit into steam. The steam spins a turbine connected to a generator. The cooling system removes the heat left over after the steam expands.",
  ],
  [
    "Subtract the plant’s own demand",
    "The plant draws electricity to heat or compress the fuel, pump coolant and process tritium. Only the surplus reaches the grid. If those systems need more than the generator produces, the plant has to draw power from the grid.",
  ],
];
function reaction() {
  const s = reactionStage;
  $("#reaction-scale-note").textContent = s < 4 ? "Not to scale" : "Energy flow";
  $("#reaction-scene").innerHTML = renderReaction(s);
  $("#reaction-caption").innerHTML =
    `<h3>${reactionSteps[s][0]}</h3><p>${reactionSteps[s][1]}</p>`;
  if (s === 1 || s === 3)
    $("#reaction-caption").innerHTML += '<button type="button" class="plasma-jump">Try heating the plasma ↓</button>';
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
// Keep the calculation on screen while someone reads it during playback.
$("#reaction-caption").addEventListener("toggle", (event) => {
  if (event.target.open) stopReaction();
}, true);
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
  updateCompressionControl();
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
function updateCompressionControl() {
  $("#compression-control").hidden = approach !== "indirect-laser" || machineMode !== "cycle";
}
function cycleOptions() {
  return { fastIgnition, uneven: approach === "indirect-laser" && $("#uneven-compression").checked };
}
function machine() {
  if (!approaches.some((a) => a.id === approach)) approach = "tokamak";
  const a = approaches.find((a) => a.id === approach);
  machineStage = Math.min(machineStage, a.stages.length - 1);
  $("#fast-ignition-control").hidden = approach !== "direct-laser";
  $("#fast-ignition").checked = fastIgnition;
  updateCompressionControl();
  const options = cycleOptions();
  const stage = operatingStep(a, machineStage, options);
  $("#machine-diagram").innerHTML = renderMachine(a.id, machineStage, options);
  if (machineMode === "cutaway") {
    mountReactor($("#reactor-explorer"), a.id, { fastIgnition });
  }
  $("#machine-description").textContent = a.description;
  $("#machine-mode-count").textContent = `${a.stages.length} stages`;
  $("#machine-stage-count").textContent =
    `Stage ${machineStage + 1} of ${a.stages.length}`;
  $("#machine-stage-title").textContent = `STAGE 0${machineStage + 1}`;
  $("#machine-stage-heading").textContent = stage.title;
  $("#machine-stage-text").textContent = stage.text;
  $("#machine-constraint").textContent = a.constraint;
  const focusedStageButton = document.activeElement?.closest?.("[data-machine-stage]");
  const stageFocus = focusedStageButton?.dataset.machineStage;
  const stageFocusHost = focusedStageButton?.closest?.("#machine-stage-list, #machine-stage-buttons")?.id;
  const stages = a.stages.map((_, i) => operatingStep(a, i, options));
  $("#machine-stage-buttons").innerHTML = stages
    .map(
      (s, i) =>
        `<button class="${i === machineStage ? "active" : ""}" data-machine-stage="${i}" aria-label="Stage ${i + 1}: ${esc(s.title)}" aria-pressed="${i === machineStage}">${i + 1}</button>`,
    )
    .join("");
  $("#machine-stage-list").innerHTML = stages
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
function selectMachine(id, stage = 0) {
  stopMachine();
  approach = id;
  if (id !== "direct-laser") fastIgnition = false;
  $("#uneven-compression").checked = false;
  machineStage = stage;
  machine();
  updateURL({ approach: id, variant: fastIgnition ? "fast-ignition" : "" });
}
$("#uneven-compression").onchange = () => {
  stopMachine();
  machineStage = Math.max(2, machineStage);
  machine();
};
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
    text: "In a D–T plasma, helium nuclei carry about a fifth of the fusion power. If they deposit all that energy in the plasma, they supply half its heating at Q = 5 and two thirds at Q = 10.",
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
      : mode === "continuous" ? "Hypothetical D–T plant · Q compares fusion power with external plasma heating" : "Hypothetical pulsed plant · Try doubling the firing rate. How many fresh targets would it need each day?";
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
  renderSelfHeating($("#self-heating"), p, r);
  $("#threshold").hidden = p.mode === "continuous";
  $$("[data-lesson]").forEach(button => button.setAttribute("aria-pressed", button.dataset.lesson === lesson));
  $("#calc-lesson-note").hidden = !lesson;
  $("#calc-lesson-note").textContent = lesson === "loss"
    ? "The heaters consume all 200 MW generated. The grid supplies the other 50 MW the plant needs."
    : lesson === "surplus" ? "The heaters draw 100 MW. After another 50 MW runs the plant, 50 MW reaches the grid." : "";
  if ($("#target-throughput")) $("#target-throughput").textContent = `${fmt(targetsPerDay(p.rate))} targets per 24 hours of continuous firing at this rate`;
  const max = Math.max(r.fusion, r.gross, r.driver, r.aux, 1);
  $("#power-flow").innerHTML = [
    ["Fusion power", r.fusion, "fusion"],
    ["Gross electricity", r.gross, ""],
    [p.mode === "continuous" ? "Electricity for heating" : "Driver demand", r.driver, "demand"],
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
    const min = Date.parse("2021-01-01"),
      max = Date.parse("2027-01-01");
    // Percentage x positions keep the time scale continuous. Vertical positions,
    // type and markers stay in CSS pixels even on a narrow phone.
    const x = (date) => `${((Date.parse(date) - min) / (max - min)) * 100}%`;
    const y = (gain) => 234 - gain * 44;
    svg = [0, 1, 2, 3, 4, 5]
      .map((v) => `<line x2="100%" y1="${y(v)}" y2="${y(v)}" ${v === 1 ? 'stroke="#44695a" stroke-dasharray="5 4"' : 'stroke="#d4dbcf"'}/>
        <text x="-10" y="${y(v) + 4}" text-anchor="end">${v}</text>`)
      .join("");
    svg += `<text x="100%" y="${y(1) + 20}" text-anchor="end" fill="#365e49">Target gain = 1</text>`;
    svg += [2021, 2022, 2023, 2024, 2025, 2026, 2027]
      .map((v) => `<text x="${x(v + "-01-01")}" y="270" class="${v % 2 ? "" : "fine-tick"}" text-anchor="middle">${v}</text>`)
      .join("");
    svg += rows
      .map((r) => {
        const ignition = r.date === "2021-08-08", crossover = r.date === "2022-12-05";
        const position = x(r.date), height = y(r.value);
        const value = esc((r.reported_display || String(r.value)).replace("approximately ", "≈"));
        const label = ignition ? "Hot-spot ignition" : "First gain above 1";
        const callout = ignition || crossover;
        const offset = ignition ? 21 : crossover ? -68 : -11;
        return `<circle cx="${position}" cy="${height}" r="4.5" fill="#b45b34"/>
          ${callout ? `<line x1="${position}" x2="${position}" y1="${height + (ignition ? 6 : -6)}" y2="${height + offset + (ignition ? -10 : 6)}" stroke="#ab5530"/>` : ""}
          <text x="${position}" y="${height + offset}" fill="#904428" font-weight="650" text-anchor="${callout ? "start" : "middle"}">${value}${callout ? `<tspan class="shot-label"> · ${label}</tspan>` : ""}</text>`;
      })
      .join("");
    $("#record-chart").innerHTML =
      `<p class="record-context">The National Ignition Facility (NIF) at Lawrence Livermore National Laboratory in California uses powerful lasers to compress tiny fuel targets. A target gain of 1 means fusion released as much energy as the lasers delivered to the target.</p>
       <svg height="280" role="img" aria-label="Selected NIF target gains. Hot-spot ignition at 0.69 in August 2021, target break-even exceeded at 1.54 in December 2022. The table below lists results through June 2026." font-size="12" fill="#51665b">${svg}</svg>
       <p class="quiet">Selected published shots only. An inconsistent October 2025 LLNL entry is excluded from this series.</p>`;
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
    return `<h3 class="risk-heading"><button class="risk-toggle" id="${toggleId}" data-risk-toggle="${t.id}" aria-expanded="false" aria-controls="${panelId}"><span class="number">${String(i + 1).padStart(2, "0")}</span><span>${esc(t.label)}</span></button></h3>
      <section class="risk-panel" id="${panelId}" aria-labelledby="${toggleId}" hidden>
        <div class="engineering-story engineering-${story.layout}">
          <div class="engineering-copy"><h4>${esc(story.title)}</h4><p class="engineering-lead">${esc(story.lead)}</p>${story.paragraphs.map(p => `<p>${esc(p)}</p>`).join("")}${story.note ? `<p class="engineering-point">${esc(story.note)}</p>` : ""}</div>
          ${engineeringDiagram(t.id)}
        </div>
        <details class="engineering-proof"><summary>What would demonstrate progress?</summary>${checks.map(r => `<div class="risk-check"><h5>${esc(r.name)}</h5><p>${esc(r.displayEvidenceNeeded || r.evidenceNeeded)}</p></div>`).join("")}</details>
        <details class="risk-references"><summary>Sources · ${sourceIds.length}</summary><div class="citation">${citations(sourceIds)}</div></details>
      </section>`;
  });
  $("#risk-questions").innerHTML = topics.join("");
}
function toggleRisk(button) {
  const opening = button.getAttribute("aria-expanded") !== "true";
  $$(".risk-toggle").forEach((b) => {
    const active = b === button && opening;
    b.setAttribute("aria-expanded", String(active));
    document.getElementById(b.getAttribute("aria-controls")).hidden = !active;
  });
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
  const columns = ["Fuel pair", "Main products", "Why use it?", "Main challenge"];
  const rows = data.fuels.map(fuel => {
    const copy = fuelCopy[fuel.name];
    const products = copy.products.map(esc).join(' <em>or</em> ');
    const cells = [products, esc(copy.benefit), esc(copy.challenge)];
    return `<tr>
      <th scope="row"><div class="fuel-identity">${fuelPairDrawing(fuel.name)}
        <div><strong>${esc(copy.symbol)}</strong>${esc(copy.name)}</div>
      </div></th>
      ${cells.map((cell, i) => `<td><span class="fuel-field" aria-hidden="true">${columns[i+1]}</span>${cell}</td>`).join("")}
    </tr>`;
  });
  modal(
    "FUEL CHOICES",
    `<div class="fuel-comparison">
      <div class="fuel-heading"><h2>Fusion fuels</h2>
        <div class="fuel-key"><span>Proton</span><span>Neutron</span></div>
      </div>
      <table aria-label="Four fusion fuels and their main reaction products">
        <thead><tr>${columns.map(name => `<th scope="col">${name}</th>`).join("")}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      <div class="fuel-sources"><strong>Sources</strong>${citations(data.fuels.flatMap(f => f.sourceIds))}</div>
    </div>`,
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,[data-cluster],a[data-goto-machine],.hero-explore");
  if (!b) return;
  if (b.matches(".plasma-jump, #follow-gain")) {
    const plasma = b.matches(".plasma-jump");
    if (plasma) stopReaction();
    else {
      $("#record-select").value = "nif";
      records();
    }
    const panel = plasma ? $("#plasma") : $("#results");
    panel.open = true;
    if (location.hash !== "#" + panel.id) history.pushState(null, "", "#" + panel.id);
    panel.querySelector("summary").focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
    return;
  }
  if (b.dataset.gotoMachine || b.matches(".hero-explore")) {
    // Preserve ordinary link behavior for a new tab or window.
    if (b.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    e.preventDefault();
    const picker = $("#approach-select");
    if ($("#detail-dialog").open) {
      lastFocus = picker;
      $("#detail-dialog").close();
    }
    const cycle = b.hasAttribute("data-cycle-stage");
    if (b.dataset.gotoMachine) {
      fastIgnition = b.dataset.fast === "true";
      selectMachine(b.dataset.gotoMachine, cycle ? +b.dataset.cycleStage : 0);
    }
    setMachineMode(cycle ? "cycle" : "cutaway");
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
    const options = cycleOptions();
    const stage = operatingStep(a, machineStage, options);
    modal(
      "MECHANISM DETAIL",
      `<h2>${esc(a.name)}</h2><div class="expanded-cycle">${renderMachine(a.id, machineStage, options)}</div><h3>${esc(stage.title)}</h3><p>${esc(stage.text)}</p>${citations(getReactorContent(a.id, { fastIgnition }).sourceIds)}`,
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
  function openLesson() {
    if (["#plasma", "#progress", "#results"].includes(location.hash))
      $(location.hash).open = true;
  }
  openLesson();
  addEventListener("hashchange", openLesson);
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
  mountDensityScale($("#density-power"));
  mountPlasmaExperiment($("#plasma-experiment"));
  const options = groupedDesignOptions(approaches);
  $("#approach-select").innerHTML = options;
  machine();
  calcControls();
  try {
    const response = await fetch("./data.json?v=97bade18", { cache: "no-cache" });
    if (!response.ok) throw Error("Dataset failed to load");
    data = await response.json();
    sourceMap = new Map(data.sources.map((s) => [s.id, s]));
    sourceNumbers = new Map(data.sources.map((s, i) => [s.id, i + 1]));
    entityMap = new Map(data.entities.map((e) => [e.id, e]));
    mountPhysicsHistory($("#physics-history"), { esc, citations, sourceUrl: sourceMap.get("PHY_007").url });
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
      ["phy_history_2021", "Hot-spot ignition at NIF"],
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
      if (target?.matches("main > section[id], #plasma, #lawson, #progress, #results"))
        target.scrollIntoView({ behavior: "instant", block: "start" });
    }
  } catch (e) {
    console.error(e);
    $("#atlas-content").innerHTML =
      '<p>The dataset could not load. Reload this page, or <a href="./fusion_atlas.json?v=a25eb5eb">download the canonical dataset</a>.</p>';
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
