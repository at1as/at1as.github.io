import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { physicsHistory, physicsProjections, historyCsv } from "./physics-history-data.js";
import { densityExample, improvements, historyPlot } from "./physics-history.js";

const atlas = JSON.parse(readFileSync(new URL("./data.json", import.meta.url)));
const entities = new Set(atlas.entities.map(entity => entity.id));
const sources = new Map(atlas.sources.map(source => [source.id, source.url]));
const all = [...physicsHistory, ...physicsProjections];
assert.equal(new Set(all.map(point => point.id)).size, all.length);
assert.equal(sources.get("PHY_007"), "https://arxiv.org/html/2505.03834v6");
for (const point of all) {
  assert.deepEqual(point.sourceIds, ["PHY_007"]);
  assert.ok([1, 2, 3].includes(point.table));
  assert.equal(point.family, point.table === 3 ? "inertial" : "magnetic");
  assert.ok(point.approach && point.facility && point.shot);
  assert.ok(point.entityId === null || entities.has(point.entityId), point.id);
  assert.match(point.date, /^\d{4}(-\d{2}-\d{2})?$/);
  assert.equal(point.year, Number(point.date.slice(0, 4)));
  for (const value of [point.temperature, point.lawson, point.triple])
    assert.ok(Number.isFinite(value) && value > 0, point.id);
  // Independent two-significant-figure rounding of both products can change
  // the ratio by several percent. Look for transcription or unit errors.
  const ratio = point.triple / (point.temperature * point.lawson);
  assert.ok(Math.abs(ratio - 1) < 0.06, point.id);
}
assert.ok(physicsHistory.every((p, i) =>
  !p.projected && p.date <= atlas.meta.as_of && (!i || p.date >= physicsHistory[i - 1].date)));
assert.ok(physicsProjections.every(p => p.projected && p.shot === "Projected"));
assert.deepEqual(physicsProjections.map(p => [p.facility, p.date, p.triple]), [
  ["SPARC", "2027", 6.2e21],
  ["ITER", "2039", 7.4e21],
]);

const seconds = { s: 1, ms: 1e-3, μs: 1e-6, ns: 1e-9, ps: 1e-12 };
for (let exponent = 20; exponent <= 30; exponent++) {
  const { time, unit } = densityExample(exponent);
  assert.ok(Math.abs(10 ** (exponent - 20) * time * seconds[unit] - 1) < 1e-12);
}
assert.deepEqual(densityExample(20), { density: "10²⁰", time: 1, unit: "s" });
assert.deepEqual(densityExample(30), { density: "10³⁰", time: 100, unit: "ps" });
for (const approach of new Set(all.map(p => p.approach))) {
  const rows = all.filter(p => p.approach === approach);
  const best = improvements(rows);
  assert.equal(best.at(-1).triple, Math.max(...rows.filter(p => !p.projected).map(p => p.triple)));
  assert.ok(best.every((p, i) => !p.projected && (!i || p.triple > best[i - 1].triple)));
}
const csv = historyCsv(sources.get("PHY_007")).trim().split("\r\n");
assert.equal(csv.length, all.length + 1);
assert.equal(csv.filter(row => row.includes('"projection"')).length, physicsProjections.length);
assert.ok(csv.every((row, i) => !i || row.endsWith(`,${all[i - 1].table},"${sources.get("PHY_007")}"`)));
assert.ok(csv.some(row => row.includes('"25 kOe, 85 kA"')));

const historical = id => physicsHistory.find(p => p.id === id);
assert.equal(physicsHistory[0].date, "1957", "year-only dates retain their precision");
assert.equal(historical("jet-1997-10-31").shot, "42976");
assert.equal(historical("jet-2023-10-09").shot, "104600");
assert.equal(historical("w7-x-2017-12-07").triple, 6.2e19);
assert.equal(historical("jt-60u-1998").entityId, null);
assert.match(historical("fuze-2022").note, /assumed a confinement time/);
assert.equal(historical("omega-2022-07-14").approach, "Laser direct drive");

// The Lawson series stops at hot-spot ignition. The separate target-gain
// series spans both sides of break-even and keeps the original DOE 2022 basis.
const ignition = physicsHistory.filter(p => p.facility === "NIF").at(-1);
const february = historical("nif-2021-02-20");
assert.equal(february.triple, ignition.triple);
assert.ok(february.temperature * 2 < ignition.temperature && february.lawson > ignition.lawson * 2);
for (const timeline of [true, false]) {
  for (const rows of [physicsHistory, all]) {
    const svg = historyPlot(rows, ignition, timeline, rows === all);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    assert.match(svg, /NIF · 8 Aug 2021/);
    const marks = [...svg.matchAll(/data-point="([^"]+)" style="transform:translate\(([^%]+)%,([^%]+)%\)"/g)];
    assert.deepEqual(marks.map(m => m[1]), rows.map(p => p.id));
    for (const [, id, x, y] of marks)
      assert.ok([x, y].every(v => +v >= 0 && +v <= 100), id);
  }
}
assert.equal(ignition.id, "nif-2021-08-08");
assert.equal(ignition.shot, "N210808");
assert.deepEqual([ignition.temperature, ignition.lawson, ignition.triple], [10.9, 1.4e21, 1.6e22]);
const [first, second] = atlas.results.filter(r => r.entity_id === "nif" && r.metric === "target gain");
assert.equal(first.date, ignition.date);
assert.equal(first.value, 0.69);
assert.equal(first.fusion_energy_uncertainty_mj, 0.07);
assert.ok(first.sourceIds.includes("PHY_007") && first.sourceIds.includes("COR_NIF_SHOTS"));
assert.match(sources.get("COR_NIF_SHOTS"), /PhysRevLett\.132\.065102/);
assert.equal(second.date, "2022-12-05");
assert.deepEqual(second.sourceIds, ["PHY_010"]);
assert.deepEqual([second.fusion_energy_mj, second.driver_energy_mj], [3.15, 2.05]);
for (const result of [first, second]) {
  assert.equal(result.boundary, "laser_energy_to_target");
  assert.equal(result.reported_display, (result.fusion_energy_mj / result.driver_energy_mj).toFixed(2));
}
console.log("PASS: density and time, history plots, projections, CSV, sources and NIF gain milestones.");
