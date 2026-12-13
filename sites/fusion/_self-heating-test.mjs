import assert from "node:assert/strict";
import { balance, defaults } from "./model.js";
import { heatingComparison } from "./self-heating.js";

function compare(changes) {
  const inputs = Object.freeze({ ...defaults.continuous, ...changes });
  return heatingComparison(inputs, Object.freeze(balance(inputs)));
}

const efficient = compare({ driver: 0.5 });
const inefficient = compare({ driver: 0.25 });
assert.deepEqual(efficient, {
  helium: 100, fraction: 2 / 3, halfHeatingQ: 5, gridQ: 7.5, maximum: 15,
});
assert.deepEqual(inefficient, { ...efficient, gridQ: 12.5 });
for (const driver of [0.25, 0.5]) {
  const { halfHeatingQ, gridQ } = compare({ driver });
  const midpoint = compare({ driver, gain: halfHeatingQ });
  assert.equal(midpoint.helium, defaults.continuous.heating);
  assert.equal(midpoint.fraction, 0.5);
  assert.equal(balance({ ...defaults.continuous, driver, gain: gridQ }).net, 0);
}
assert.equal(compare({ heating: 0 }), null);
assert.equal(compare({ driver: 0 }), null);
assert.equal(compare({ gain: 0 }).fraction, 0);
for (const mode of ["pulsed", "inertia"]) assert.equal(compare(defaults[mode]), null);
for (const key of ["capture", "thermal"]) {
  assert.deepEqual(compare({ [key]: 0 }), { ...efficient, gridQ: null });
}
const beyond = compare({ gain: 100, heating: 1, driver: 0.01, capture: 0.01, thermal: 0.01, aux: 500 });
assert.equal(beyond.maximum, 100);
assert.ok(beyond.gridQ > beyond.maximum);
for (let tick = 0; tick <= 1000; tick++) {
  const gain = tick / 10;
  const { fraction, maximum } = compare({ gain });
  assert.ok(maximum >= gain);
  assert.ok(Math.abs(fraction - gain / (gain + 5)) < 1e-12);
}
console.log("PASS: D–T plasma heating, grid thresholds, slider range, and undefined cases.");
