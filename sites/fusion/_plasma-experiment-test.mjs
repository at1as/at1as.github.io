import assert from "node:assert/strict";
import { plasmaExample } from "./plasma-experiment.js";

// Follow the reader's experiment. Switch off the heaters, improve confinement,
// then lower the density. Each comparison holds the other settings fixed.
const initial = plasmaExample(2, 1, 0, true);
assert.ok(initial.external > 0);
const withoutHeaters = plasmaExample(2, 1, 0, false);
assert.equal(withoutHeaters.sustained, false);
assert.equal(withoutHeaters.heating, initial.heating);
assert.equal(withoutHeaters.cooling, initial.cooling);
const confined = plasmaExample(2, 1, 2, false);
assert.ok(confined.sustained);
assert.match(confined.explanation, /ignition/);
assert.ok(!plasmaExample(2, 0, 2, false).sustained);
assert.ok(!plasmaExample(0, 2, 2, false).sustained);

for (const temperature of [0, 1, 2]) {
  for (const density of [0, 1, 2]) {
    for (const confinement of [0, 1, 2]) {
      const off = plasmaExample(temperature, density, confinement, false);
      const on = plasmaExample(temperature, density, confinement, true);
      assert.equal(off.external, 0);
      assert.equal(on.external + on.heating, Math.max(on.heating, on.cooling));
      assert.equal(off.sustained, off.heating >= off.cooling);
      assert.ok(on.heating + on.external <= 5 && on.cooling <= 5);
      if (density) assert.ok(off.heating >= plasmaExample(temperature, density - 1, confinement, false).heating);
      if (temperature) assert.ok(off.heating >= plasmaExample(temperature - 1, density, confinement, false).heating);
      if (confinement) assert.ok(off.cooling < plasmaExample(temperature, density, confinement - 1, false).cooling);
    }
  }
}
console.log("PASS: guided plasma experiment and all 54 heating, temperature, density and confinement cases.");
