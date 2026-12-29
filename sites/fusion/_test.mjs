import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  massBeforeU,
  massAfterU,
  massDifferenceU,
  reactionEnergyMeV,
} from "./reaction-physics.js";
import { balance, balanceEquations, defaults, readScenario, targetCost } from "./model.js";
import { approaches, operatingStep, renderMachine } from "./diagrams.js";
import { torusPoint, torusPointVisible } from "./schematic-torus.js";
import { coil, divertor, field } from "./tokamak-overview.js";
import { renderGainDiagram } from "./gain-diagram.js";
import { renderReaction, fuelPairDrawing } from "./reaction-diagrams.js";
import { fuelCopy } from "./reader-content.js";
import { efficiencyExamples, engineeringDiagram } from "./engineering-diagrams.js";
import { engineeringPanels } from "./engineering-content.js";
import {
  atlasFamilies, atlasFamilyId, matchesApproach, readApproachFilters,
  sourceTypeLabel, claimSourceLabels,
} from "./atlas-metadata.js";
const snapshot = JSON.parse(readFileSync(new URL("./data.json", import.meta.url), "utf8"));
const sources = new Map(snapshot.sources.map(s => [s.id, s]));
assert.deepEqual(Object.keys(engineeringPanels).sort(), snapshot.riskThemes.map(t => t.id).sort());
for (const [id, panel] of Object.entries(engineeringPanels)) {
  const diagram = engineeringDiagram(id);
  assert.match(diagram, /<figure/);
  assert.doesNotMatch(diagram, /NaN|undefined/);
  for (const id of panel.sourceIds) assert.ok(sources.has(id), `engineering source ${id} must exist`);
}
assert.match(engineeringDiagram("sustained_operation"), />100 ms</);
assert.match(engineeringDiagram("sustained_operation"), /864,000 targets/);
// The worked comparison changes heating efficiency alone: identical plasma
// performance can yield either an electrical surplus or a shortfall.
assert.deepEqual(efficiencyExamples.map(e => e.fusion), [500, 500]);
assert.deepEqual(efficiencyExamples.map(e => e.gross), [200, 200]);
assert.deepEqual(efficiencyExamples.map(e => e.driver), [100, 200]);
assert.deepEqual(efficiencyExamples.map(e => e.net), [50, -50]);
for (const source of snapshot.sources) {
  assert.notEqual(sourceTypeLabel(source), "Source type not recorded", source.id);
  if (source.source_type.startsWith("company_")) {
    assert.ok(sourceTypeLabel(source).startsWith("Company"), "a company summary must not become a peer-reviewed source");
  }
}
assert.equal(sourceTypeLabel(), "Source type not recorded");
assert.deepEqual(claimSourceLabels({ sourceIds: ["MAG_TAE_NATURE"] }, sources), ["Peer-reviewed paper"]);
assert.deepEqual(claimSourceLabels({ sourceIds: ["MAG_THEA_CANIS"] }, sources), ["Preprint"]);
assert.deepEqual(claimSourceLabels({ sourceIds: ["MAG_PROXIMA_PAPER"] }, sources), ["Company source"]);
assert.deepEqual(claimSourceLabels({ sourceIds: ["MAG_TAE_NATURE", "MAG_THEA_CANIS", "MAG_TAE_NATURE"] }, sources), ["Peer-reviewed paper", "Preprint"]);
const configurations = snapshot.approaches.map(a => ({ ...a, family: atlasFamilyId(a.family) }));
for (const entity of snapshot.entities) {
  assert.ok(atlasFamilies.some(f => f.id === atlasFamilyId(entity.family)), entity.id);
  assert.ok(matchesApproach(entity, "", ""));
  if (entity.approachId) {
    const choice = configurations.find(c => c.id === entity.approachId);
    assert.ok(matchesApproach(entity, choice.family, choice.id));
  }
}
const designFilters = query => readApproachFilters(new URLSearchParams(query), configurations);
assert.deepEqual(designFilters("family=approach:stellarator"), { family: "magnetic", configuration: "stellarator" });
assert.deepEqual(designFilters("family=magnetic_pulsed"), { family: "magnetic", configuration: "z_pinch" });
assert.deepEqual(designFilters("family=inertial&configuration=tokamak"), { family: "magnetic", configuration: "tokamak" });
assert.deepEqual(designFilters("family=missing&configuration=missing"), { family: "", configuration: "" });
assert.deepEqual(snapshot.entities.filter(e => matchesApproach(e, "enabling_systems", "")).map(e => e.id), ["kyoto-fusioneering", "ifmif-dones", "craft"]);
assert.ok(matchesApproach(snapshot.entities.find(e => e.id === "zap-energy"), "magnetic", "z_pinch"));
assert.ok(!matchesApproach(snapshot.entities[0], "inertial", "tokamak"));
// The highlighted routes must match the accounting boundary, including in
// the vertical phone layout. Plant electricity is not fuel or plasma input.
const gainRoutes = [
  [["absorbed"], ["fusion"]],
  [["delivered"], ["fusion"]],
  [["delivered"], ["fusion"]],
  [["electricity"], ["returned"]],
  [["aux", "electricity"], ["export", "gross"]],
];
for (const [index, [inputs, outputs]] of gainRoutes.entries()) {
  const diagram = renderGainDiagram(index);
  assert.ok(!/NaN|undefined/.test(diagram));
  assert.ok(diagram.includes(`data-boundary-box="${index}"`), "render an explicit measurement boundary box");
  const ids = [...diagram.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size, "responsive diagrams must have unique SVG references");
  for (const match of diagram.matchAll(/url\(#([^)]*)\)/g)) assert.ok(ids.includes(match[1]));
  const scenes = [...diagram.matchAll(/<svg\b[\s\S]*?<\/svg>/g)].map(m => m[0]);
  assert.equal(scenes.length, 2);
  for (const scene of scenes) {
    const routes = [...scene.matchAll(/data-energy-flow="([^"]+)" data-count="([^"]+)"/g)];
    assert.deepEqual(routes.filter(m => m[2] === "input").map(m => m[1]).sort(), inputs);
    assert.deepEqual(routes.filter(m => m[2] === "output").map(m => m[1]).sort(), outputs);
    assert.ok(routes.some(m => m[1] === "return"), "show recirculating plant use in every view");
    assert.ok(routes.some(m => m[1] === "aux"), "show auxiliary plant loads in every view");
    assert.ok(routes.some(m => m[1] === "export"), "show the grid in the broader context");
    if (index === 3) {
      assert.ok(routes.some(m => m[1] === "recycled"));
      assert.ok(routes.some(m => m[1] === "fusion-contribution"));
      assert.ok(!routes.some(m => m[1] === "gross"), "recovery must not imply thermal generation");
    } else {
      assert.ok(routes.some(m => m[1] === "heat"), "show heat capture before the turbine in both layouts");
      if (index < 2) assert.ok(routes.some(m => m[1] === "coupling-loss"), "show target losses in both laser views");
    }
    if (scene.includes("energy-scene-mobile")) {
      // A correct data-count label alone cannot catch a misplaced dashed box.
      const [, left, top, width, height] = scene.match(
        /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" rx="\d+" class="energy-boundary-rect"/,
      ).map(Number);
      const inside = (x, y) => x > left && x < left + width && y > top && y < top + height;
      const path = id => scene.match(new RegExp(`data-energy-flow="${id}"[^>]* d="([^"]+)"`))[1];
      function crossing(id) {
        const [, x, y, axis, end] = path(id).match(/^M(\d+) (\d+)([HV])(\d+)$/);
        return [inside(+x, +y), axis === "H" ? inside(+end, +y) : inside(+x, +end)];
      }
      if (index < 4) {
        assert.deepEqual(crossing(inputs[0]), [false, true], "input must enter the measured system");
        assert.deepEqual(crossing(outputs[0]), [true, false], "output must leave the measured system");
        const busX = Number(path("return").match(/H(\d+)V/)[1]);
        assert.ok(busX < left, "plant return bus must bypass the measured system");
      } else {
        assert.deepEqual(crossing("export"), [true, false], "only net export crosses to the outside grid");
        assert.deepEqual(crossing("electricity"), [true, true], "driver demand stays inside the plant");
      }
    }
  }
}
const heroTorus = { R: 146, r: 42, h: 48, stellarator: false };
assert.equal(
  torusPointVisible(torusPoint(Math.PI / 2, 0, heroTorus, 1.025), heroTorus),
  true,
  "near outer surface is visible",
);
assert.equal(
  torusPointVisible(
    torusPoint(Math.PI / 2, Math.PI, heroTorus, 1.025),
    heroTorus,
  ),
  false,
  "near inner surface is hidden by the torus",
);
assert.equal(
  torusPointVisible(torusPoint(3.4, 3.4, heroTorus, 1.025), heroTorus),
  false,
  "a front-facing far surface can still be occluded by the near torus",
);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);
assert.ok(massAfterU < massBeforeU);
close(massDifferenceU, 0.018882833325);
assert.ok(reactionEnergyMeV > 17.58 && reactionEnergyMeV < 17.6);
assert.equal(reactionEnergyMeV.toFixed(1), "17.6");
const steps = Array.from({ length: 6 }, (_, stage) => renderReaction(stage));
for (const svg of steps) {
  assert.match(svg, /role="img" aria-label="[^"]+"/);
  assert.doesNotMatch(svg, /NaN|undefined/);
  for (const [, id] of svg.matchAll(/url\(#([\w-]+)\)/g)) {
    assert.ok(svg.includes(`id="${id}"`), `missing SVG paint ${id}`);
  }
}
const counts = (svg, prefix = "dt") => ["proton", "neutron"].map(name => svg.split(`fill="url(#${prefix}-${name})"`).length - 1);
// The dialog and the D–T walkthrough can coexist on screen. Keep the
// gradient ids distinct and check both isotope counts and reaction branches.
const fuelTotals = { "D-T": [2, 3], "D-D": [2, 2], "D-He3": [3, 2], "p-B11": [6, 6] };
for (const { name } of snapshot.fuels) {
  const graphic = fuelPairDrawing(name);
  assert.deepEqual(counts(graphic, "fuel-" + name), fuelTotals[name], name);
  assert.equal(fuelCopy[name].products.length, name === "D-D" ? 2 : 1);
  for (const [, id] of graphic.matchAll(/url\(#([\w-]+)\)/g)) {
    assert.ok(graphic.includes(`id="${id}"`));
    assert.ok(!steps[0].includes(`id="${id}"`));
  }
}
assert.deepEqual(counts(steps[0]), [2, 3], "D and T together");
assert.deepEqual(counts(steps[2]), [4, 6], "reactants and products shown together");
assert.deepEqual(counts(steps[3]), [2, 3], "helium-4 and the free neutron");
for (const mass of [massBeforeU, massAfterU, massDifferenceU]) {
  assert.ok(steps[2].includes(mass.toFixed(6) + " u"));
}
const energies = [...steps[3].matchAll(/>([\d.]+) MeV/g)].map(m => Number(m[1]));
assert.deepEqual(energies, [3.5, 14.1]);
assert.equal(energies.reduce((a, b) => a + b).toFixed(1), reactionEnergyMeV.toFixed(1));
assert.match(steps[4], />Boiler</);
assert.doesNotMatch(steps[4], />Net electricity</);
assert.match(steps[5], />Net electricity</);
close(balance(defaults.continuous).net, 50);
const smallPlant = { ...defaults.continuous, heating: 1, driver: 1, aux: 0 };
close(balance({ ...smallPlant, gain: 2.4 }).net, -0.04);
close(balance({ ...smallPlant, gain: 2.6 }).net, 0.04);
for (const [gain, gross, net] of [[2.4, "0.96", "-0.04"], [2.5, "1", "0"], [2.6, "1.04", "0.04"]]) {
  const p = { ...smallPlant, gain };
  const lines = balanceEquations(p, balance(p));
  assert.equal(lines[1], `Gross = 0.4 × 1 × ${gain} = ${gross} MW`);
  assert.equal(lines.at(-1), `Net = ${gross} − 1 − 0 = ${net} MW`);
}
const pulse = balanceEquations(defaults.inertia, balance(defaults.inertia));
assert.match(pulse[2], /100 \/ 0\.12 ≈ 833\.333/);
assert.equal(pulse[3], "Other = 5 MJ × 10 Hz = 50 MW");
assert.match(pulse[4], /≈ 241\.666/);
assert.equal(balance({ ...smallPlant, gain: 100, heating: 10, driver: 0.25, capture: 0.8, thermal: 0.05 }).net, 0,
  "40 MW of gross power and 40 MW of plant demand are break-even");
close(balance({ ...defaults.continuous, driver: 0.25 }).net, -50);
close(balance(defaults.pulsed).net, 600);
close(balance({ ...defaults.pulsed, driver: 0.1 }).net, 100);
close(balance({ ...defaults.inertia, rate: 1 }).net, 24.16666666666667);
close(balance(defaults.inertia).net, 241.66666666666663);
close(balance({ ...defaults.inertia, gain: 40 }).net, 916.6666666666666);
close(
  balance({ ...defaults.inertia, gain: 40, driver: 0.15 }).net,
  1083.3333333333333,
);
assert.ok(balance({ ...defaults.continuous, driver: 0 }).error);
for (const key of ["capture", "thermal"]) {
  const r = balance({ ...defaults.continuous, [key]: 0 });
  close(r.gross, 0);
  close(r.net, -150);
  assert.equal(r.threshold, null);
}
assert.equal(
  balance({ ...defaults.continuous, heating: 0, aux: 0 }).ratio,
  null,
);
assert.equal(balance({ ...defaults.continuous, heating: 0 }).threshold, null);
assert.equal(targetCost(10, 1, 0), null);
close(targetCost(10, 1, 500), 72);
close(targetCost(10, 1, 1500), 24);
assert.equal(readScenario(new URLSearchParams("driver=0")).driver, 0.01);
assert.equal(readScenario(new URLSearchParams("gain=NaN")).gain, 10);
assert.equal(readScenario(new URLSearchParams("gain=999")).gain, 100);
assert.equal(readScenario(new URLSearchParams("mode=inertia&aux=500")).aux, 50);
assert.equal(readScenario(new URLSearchParams("gain=&thermal= ")).gain, 10);
assert.equal(readScenario(new URLSearchParams("gain=&thermal= ")).thermal, 0.4);
assert.equal(
  readScenario(new URLSearchParams("driver=.333&gain=10.26")).driver,
  0.33,
);
assert.equal(
  readScenario(new URLSearchParams("driver=.333&gain=10.26")).gain,
  10.3,
);
assert.equal(
  readScenario(new URLSearchParams("mode=unknown")).mode,
  "continuous",
);
assert.ok(balance({ ...defaults.continuous, mode: "unknown" }).error);
assert.equal(approaches.length, 15);
// All the illustrated TF coils share a cross-section. The full winding
// must clear the divertor, even where it is obscured by the plasma.
for (let i = 0; i < 720; i++) {
  const [r, y] = coil(0, Math.PI * i / 360);
  const dr = Math.max(0, divertor.inner - r, r - divertor.outer);
  const dy = Math.max(0, divertor.bottom - y, y - divertor.top);
  assert.ok(Math.hypot(dr, dy) > 8.5, "Landing diagram coil intersects the divertor");
}
for (const phase of [0.52, 0.52 + Math.PI / 2]) {
  const distance = t => Math.hypot(...field(t, phase).map((v, i) => v - field(0, phase)[i]));
  assert.ok(distance(2 * Math.PI) > 1 && distance(4 * Math.PI) < 1e-6,
    "Landing diagram field must close after two turns");
}
for (const [file, height] of [["project-card.png", 675], ["share-card.png", 630]]) {
  const png = readFileSync(new URL(file, import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, height]);
}
const fastFrames = [0, 1, 2, 3].map(stage =>
  renderMachine("direct-laser", stage, { fastIgnition: true }),
);
assert.deepEqual(fastFrames.map(f => f.includes('class="machine-laser"')), [false, true, false, false]);
assert.deepEqual(fastFrames.map(f => f.includes("Ignition pulse")), [false, false, true, false]);
assert.ok(!fastFrames.some(f => f.includes(">Field</text>")));
assert.ok(!renderMachine("direct-laser", 2).includes("Ignition pulse"));
const indirect = approaches.find(a => a.id === "indirect-laser");
const uneven = { uneven: true };
assert.match(renderMachine(indirect.id, 3), /class="machine-fusion-core"/);
for (const stage of [2, 3]) {
  const frame = renderMachine(indirect.id, stage, uneven);
  const step = operatingStep(indirect, stage, uneven);
  assert.notEqual(step.title, indirect.stages[stage].title);
  assert.ok(frame.includes(step.title) && frame.includes(step.text));
  assert.doesNotMatch(frame, /class="machine-fusion-core"|NaN|undefined/);
}
for (const [id, label, shape] of [
  ["mirror", "Central plasma", "machine-plasma-fill"],
  ["dipole", "Dipole field", "machine-field"],
  ["z-pinch", "Encircling field", "machine-field"],
]) {
  for (const stage of [0, 1, 2, 3]) {
    const svg = renderMachine(id, stage);
    assert.equal(svg.includes(`class="${shape}"`), stage > 0, `${id} stage ${stage}: ${shape}`);
    assert.equal(svg.includes(`>${label}</text>`), stage > 0, `${id} stage ${stage}: ${label}`);
  }
}
for (const [id, shape] of [
  ["tokamak", heroTorus],
  ["spherical", { R: 98, r: 53, h: 88, stellarator: false }],
  ["stellarator", { ...heroTorus, stellarator: true }],
]) {
  const empty = renderMachine(id, 0);
  assert.ok(!empty.includes(">Plasma</text>") && !empty.includes(">Field</text>"),
    `${id}: startup diagram labels systems before they appear`);
  for (const stage of [1, 2, 3]) {
    const frame = renderMachine(id, stage);
    assert.ok(frame.includes(">Field</text>") && frame.includes(">Plasma</text>"));
    if (stage < 2) continue;
    // The heating arrow must reach the projected plasma between adjacent coils.
    const tip = frame.match(/<path d="M[\d.]+ [\d.]+L([\d.]+) ([\d.]+)M[^"]+" class="machine-heating-arrow"/);
    assert.ok(tip);
    const t = 0.95 * Math.PI;
    const [x, y] = torusPoint(t, 0, shape, 0);
    const radius = (tip[1] - 372) / Math.cos(t);
    const height = (230 + 0.45 * radius * Math.sin(t) - tip[2]) / 0.88;
    assert.ok(Math.hypot((radius - x / Math.cos(t)) / shape.r, (height - y) / shape.h) < 1,
      `${id}: heating arrow misses its target`);
    if (stage < 3) continue;
    const targets = [...frame.matchAll(/<path d="([^"]+)" class="machine-divertor"/g)];
    assert.equal(targets.length, shape.stellarator ? 2 : 1);
    const vertices = targets.flatMap(m => [...m[1].matchAll(/[ML]([\d.]+) ([\d.]+)/g)]);
    const exhaust = [...frame.matchAll(/<path d="M[\d.]+ ([\d.]+)L([\d.]+) ([\d.]+)M[^"]+" class="machine-exhaust-arrow"/g)];
    assert.equal(exhaust.length, 2);
    for (const [, startY, x2, y2] of exhaust)
      assert.ok(+y2 > +startY && vertices.some(([, px, py]) => Math.hypot(px - x2, py - y2) < 2),
        `${id}: exhaust must travel down from the plasma edge to a divertor target`);
  }
}
for (const design of ["beam-frc", "pulsed-frc"]) {
  const section = renderMachine(design, 2);
  const axis = design === "beam-frc" ? 236 : 237;
  const loops = [...section.matchAll(/<ellipse [^>]*cy="([\d.]+)"[^>]*ry="([\d.]+)" class="machine-field"/g)];
  assert.equal(loops.length, 4);
  assert.ok(loops.every(([, y, radius]) => Math.abs(Number(y) - axis) > Number(radius)),
    "closed FRC contours must stay off the symmetry axis");
}
const dipoleSection = renderMachine("dipole", 1);
assert.equal([...dipoleSection.matchAll(/<path d="[^"]+Z" class="machine-field"/g)].length, 6,
  "the dipole field closes around each side of the ring in section");
for (const a of approaches) {
  const frames = a.stages.map((_, i) => renderMachine(a.id, i));
  for (const [i, frame] of frames.entries()) {
    if (a !== indirect || i < 2) assert.equal(renderMachine(a.id, i, uneven), frame);
  }
  assert.equal(new Set(frames).size, a.stages.length);
  for (const f of frames) {
    assert.ok(f.includes('viewBox="0 0 760 470"'));
    assert.ok(!/NaN|undefined/.test(f));
    assert.equal(f.includes("Blue lines show the magnetic field."), f.includes(">Field</text>"));
    if (a.id.endsWith("-laser")) assert.ok(!f.includes("Blue lines"));
  }
}
console.log(
  "PASS: source provenance, linked approach filters, 5 gain boundaries in both layouts, 7 supplied power examples, negative/zero/invalid cases, scenario bounds, target costs, 60 diagram states, and D–T mass/energy conversion.",
);
