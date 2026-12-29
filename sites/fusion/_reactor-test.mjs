import assert from "node:assert/strict";
import { Box3, Vector3, Raycaster, DoubleSide } from "./assets/vendor/three.module.min.js";
import { readFileSync } from "node:fs";
import { buildReactor, applyReactorLayers } from "./reactor-geometry.js";
import { loopFieldDirection } from "./reactor-fields.js";
import {
  getReactorContent,
  getEntityReactorOptions,
  getInfrastructureContent,
} from "./reactor-content.js";
import { approaches } from "./diagrams.js";
const data = JSON.parse(readFileSync(new URL("./data.json", import.meta.url)));
const sources = new Set(data.sources.map((s) => s.id));
let cases = 0,
  models = 0,
  infrastructure = 0;
const checkedWindings = new Set();
function validate(id, options = {}) {
  const model = buildReactor(id, options),
    content = getReactorContent(id, options);
  const ids = new Set(content.parts.map((p) => p.id));
  assert.equal(ids.size, content.parts.length, `${id}: duplicate system`);
  assert.deepEqual(
    new Set(model.parts.map((p) => p.id)),
    ids,
    `${id}: geometry/content mismatch`,
  );
  assert.equal(
    content.defaultPart,
    null,
    `${id}: new configurations must start with no selected component`,
  );
  if (options.experimental)
    assert.ok(
      options.entityId === "iter"
        ? content.parts.find(p => p.id === "blanket")?.name === "Shielding blanket"
        : !ids.has("blanket"),
      `${id}: research device must not get a plant blanket`,
    );
  // Hiding hardware must also remove solid equipment in mixed systems such as
  // heating injectors, laser drivers and exhaust collectors, leaving paths.
  applyReactorLayers(model, {
    structure: false,
    field: true,
    plasma: true,
    flow: true,
  });
  model.root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.material.isMeshStandardMaterial)
      assert.equal(
        mesh.visible,
        false,
        `${id}/${mesh.userData.partId}: equipment survived Hardware off`,
      );
    else
      assert.equal(
        mesh.visible,
        true,
        `${id}: Hardware off hid a field, fuel or energy path`,
      );
  });
  // Conversely, hiding energy paths must retain the solid equipment.
  applyReactorLayers(model, {
    structure: true,
    field: true,
    plasma: true,
    flow: false,
  });
  let flowMeshes = 0;
  model.root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.userData.layer === "flow") {
      flowMeshes++;
      assert.equal(mesh.visible, false, `${id}: energy path still visible`);
    }
    if (mesh.material.isMeshStandardMaterial)
      assert.equal(mesh.visible, true, `${id}: Energy paths off hid equipment`);
  });
  if (!options.experimental) assert.ok(flowMeshes > 0, `${id}: no energy paths tested`);
  applyReactorLayers(model, {
    structure: true,
    field: true,
    plasma: true,
    flow: true,
  });
  for (const p of content.parts) {
    assert.ok(p.description && p.challenge && p.role);
    for (const related of p.connectsTo)
      assert.ok(ids.has(related), `${id}: broken connection ${related}`);
    for (const source of p.sourceIds)
      assert.ok(sources.has(source), `${id}: unknown source ${source}`);
  }
  const before = model.parts.map((p) => p.object.position.clone());
  model.update(0);
  model.update(3.14);
  model.parts.forEach((p, i) =>
    assert.ok(
      p.object.position.equals(before[i]),
      `${id}: animation moved component group`,
    ),
  );
  model.root.updateMatrixWorld(true);
  const centers = model.parts.map((p) => {
    const bounds = new Box3();
    p.object.traverse((mesh) => {
      if (mesh.isMesh && !mesh.userData.tracer)
        bounds.union(new Box3().setFromObject(mesh));
    });
    return bounds.getCenter(new Vector3());
  });
  for (let i = 0; i < centers.length; i++)
    for (let j = i + 1; j < centers.length; j++) {
      let previous = centers[i].distanceTo(centers[j]);
      for (const fraction of [0.01, 0.25, 0.5, 0.75, 1]) {
        const a = centers[i]
          .clone()
          .addScaledVector(model.parts[i].explode, fraction);
        const b = centers[j]
          .clone()
          .addScaledVector(model.parts[j].explode, fraction);
        const distance = a.distanceTo(b);
        assert.ok(
          distance + 1e-7 >= previous,
          `${id}: separating ${model.parts[i].id}/${model.parts[j].id} moved them closer`,
        );
        previous = distance;
      }
    }
  // A periodic skin must meet itself: finite vertices alone do not catch a seam.
  model.root.traverse((mesh) => {
    const grid = mesh.geometry?.userData.surfaceGrid;
    if (!grid?.periodic) return;
    const vertices = mesh.geometry.attributes.position;
    for (let j = 0; j <= grid.cross; j++) {
      const first = new Vector3().fromBufferAttribute(vertices, j);
      const last = new Vector3().fromBufferAttribute(
        vertices,
        grid.longitudinal * (grid.cross + 1) + j,
      );
      assert.ok(
        first.distanceTo(last) < 1e-5,
        `${id}: open seam in ${mesh.userData.partId}`,
      );
    }
  });
  const group = (partId) => model.parts.find((p) => p.id === partId)?.object;
  const meshes = (partId) => group(partId)?.children || [];
  const rays = (partId) => meshes(partId)
    .filter(m => m.geometry.type === "CylinderGeometry" && m.userData.layer === "flow")
    .map(m => [-1, 1].map(sign => new Vector3(0, sign * m.geometry.parameters.height / 2, 0)
      .applyMatrix4(m.matrixWorld)));
  function intersects([start, end], objects) {
    const ray = new Raycaster(start, end.clone().sub(start).normalize(), 0, start.distanceTo(end));
    return objects.some(mesh => {
      const previous = mesh.material.side;
      mesh.material.side = DoubleSide;
      const crossed = ray.intersectObject(mesh, false).length > 0;
      mesh.material.side = previous;
      return crossed;
    });
  }
  const paths = (partId) =>
    group(partId)
      ?.children.filter((m) => m.geometry.type === "TubeGeometry")
      .map((m) => m.geometry.parameters.path) || [];
  if (["tokamak", "spherical", "stellarator"].includes(id)) {
    assert.ok(paths("coils").length);
    for (const path of paths("coils"))
      assert.ok(path.closed, `${id}: open magnet winding`);
    const layout = id + (options.variant || "");
    if (!checkedWindings.has(layout)) {
      checkedWindings.add(layout);
      // Exclude decorative winding seams and panel edges.
      const windings = meshes("coils")
        .filter(m => m.geometry.type === "TubeGeometry" && !m.userData.trim)
        .map(m => ({
          bounds: new Box3().setFromObject(m),
          points: m.geometry.parameters.path.getPoints(120),
          radius: m.geometry.parameters.radius,
        }));
      for (const [i, a] of windings.entries()) {
        for (const b of windings.slice(i + 1)) {
          if (!a.bounds.intersectsBox(b.bounds)) continue;
          const spacing = (a.radius + b.radius) ** 2;
          assert.ok(!a.points.some(p => b.points.some(q => p.distanceToSquared(q) < spacing)),
            `${layout}: overlapping coil windings`);
        }
      }
    }
    const targets = meshes("exhaust").filter(m => m.geometry.type === "TubeGeometry");
    for (const ray of rays("heating"))
      assert.ok(!intersects(ray, meshes("coils")), `${id}: heating beam blocked by winding`);
    assert.ok(rays("exhaust").length);
    for (const segment of rays("exhaust"))
      assert.ok(intersects(segment, targets), `${id}: exhaust misses divertor`);
    if (options.variant === "planar_coil_stellarator") {
      const sizes = paths("coils").map(p => new Box3().setFromPoints(p.points).getSize(new Vector3()).length());
      assert.ok(sizes.some(s => s > 3) && sizes.some(s => s < 1), "Thea needs encircling and shaping coils");
    }
  }
  if (id === "tokamak" || id === "spherical") {
    const lines = paths("field");
    assert.ok(lines.length > 0 && lines.every(path => path.closed),
      `${id}: the illustrated two-turn field should meet itself`);
  }
  if (id === "spherical") {
    const minRadius = mesh => {
      const p = mesh.geometry.attributes.position;
      let radius = Infinity;
      for (let i = 0; i < p.count; i++)
        radius = Math.min(radius, Math.hypot(p.getX(i), p.getZ(i)));
      return radius;
    };
    const wall = minRadius(meshes("vessel")[0]);
    assert.ok(minRadius(meshes("coils")[0]) + 0.1 < wall, "Spherical center stack overlaps wall");
    if (ids.has("blanket")) assert.ok(wall < minRadius(meshes("blanket")[0]));
    const plasmaBounds = new Box3().setFromObject(group("plasma"));
    const divertorBounds = new Box3();
    for (const mesh of group("exhaust").children.filter(
      (m) => m.geometry.type === "TubeGeometry",
    ))
      divertorBounds.union(new Box3().setFromObject(mesh));
    assert.ok(
      divertorBounds.max.y < plasmaBounds.min.y - 0.1,
      "spherical: divertor intersects confined plasma",
    );
  }
  if (id === "dipole") {
    const lines = paths("field");
    assert.ok(lines.length, "dipole: missing flux lines");
    for (const path of lines) {
      assert.ok(path.closed, "dipole: flux line terminates in the chamber");
      for (const p of path.getPoints(180))
        assert.ok(
          Math.hypot(Math.hypot(p.x, p.z) - 1.05, p.y) > 0.28,
          "dipole: flux line crosses ring housing",
        );
    }
    group("plasma").traverse((mesh) => {
      const vertices = mesh.geometry?.attributes.position;
      if (!vertices) return;
      for (let i = 0; i < vertices.count; i++) {
        const p = new Vector3().fromBufferAttribute(vertices, i);
        assert.ok(
          Math.hypot(Math.hypot(p.x, p.z) - 1.05, p.y) > 0.28,
          "dipole: plasma intersects ring housing",
        );
      }
    });
  }
  if (id === "beam-frc" || id === "pulsed-frc") {
    const core = meshes("plasma")[0];
    const injectors = rays("injector");
    assert.ok(injectors.length, `${id}: missing injection paths`);
    for (const ray of injectors)
      assert.ok(!intersects(ray, [...meshes("coils"), ...meshes("vessel")]),
        `${id}: injector blocked by coil or vessel`);
    const fieldPaths = paths("field");
    assert.ok(
      fieldPaths.some((p) => p.closed) && fieldPaths.some((p) => !p.closed),
      `${id}: missing closed core or open external field`,
    );
    for (const path of fieldPaths.filter((p) => p.closed)) {
      assert.ok(
        path.getTangent(0).x * path.getTangent(0.5).x < -0.9,
        `${id}: axial field must reverse between outer and inner legs`,
      );
      for (const p of path.getPoints(100))
        assert.ok(Math.hypot(p.y, p.z) > 0.08 &&
          p.clone().divide(core.scale).length() < core.geometry.parameters.radius,
          `${id}: closed flux must remain inside the plasma and clear of the axis`);
    }
  }
  if (id === "mirror" && options.experimental)
    assert.ok(!ids.has("collector"), "WHAM should omit the proposed power collector");
  if (id === "z-pinch") {
    assert.ok(rays("exhaust").length, "Z-pinch needs an exhaust path");
    for (const ray of rays("exhaust"))
      assert.ok(!intersects(ray, [...meshes("electrodes"), ...meshes("capacitors")]),
        "Z-pinch exhaust blocked by electrode or power lead");
  }
  if (id === "magnetized-target" && group("drivers").userData.driverType === "mechanical") {
    for (const ray of rays("drivers"))
      assert.ok(!intersects(ray, meshes("blanket")), "Mechanical driver blocked by blanket tile");
    for (const ray of rays("injector"))
      assert.ok(!intersects(ray, meshes("liner")), "Plasma injection path blocked by liner");
    const loops = paths("plasma");
    for (const [i, a] of loops.entries())
      for (const b of loops.slice(i + 1)) {
        const samples = b.getPoints(100);
        assert.ok(a.getPoints(100).every(p => samples.every(q => p.distanceTo(q) > 0.04)),
          "Illustrated field lines cross inside magnetized target");
      }
  }
  if (id.endsWith("-laser")) {
    const radius = meshes("target")[0].geometry.parameters.radius;
    for (const ray of [...rays("drivers"), ...rays("ignition")])
      assert.ok(!intersects(ray, [...meshes("blanket"), ...meshes("vessel")]),
        `${id}: beam obstructed by blanket or chamber`);
    const illumination = id === "direct-laser" ? rays("drivers") : rays("hohlraum");
    assert.ok(illumination.length && illumination.every(([, end]) => Math.abs(end.length() - radius) < 1e-6),
      `${id}: illumination must arrive at capsule surface`);
    if (id === "direct-laser") {
      const sum = new Vector3();
      for (const [a] of rays("drivers")) sum.add(a.normalize());
      assert.ok(sum.length() < 1e-5, "Direct-drive illustration is unbalanced");
    }
  }
  const active = (partId, time) => {
    model.update(time);
    return meshes(partId).some(m => m.userData.tracer && m.material.opacity > 0);
  };
  if (ids.has("ignition")) {
    assert.ok(active("drivers", 1) && !active("ignition", 1));
    assert.ok(!active("drivers", 3.5) && active("ignition", 3.5));
  }
  if (id === "hybrid-laser") {
    assert.ok(active("drivers", 1) && !active("hohlraum", 1));
    assert.ok(!active("drivers", 3.5) && active("hohlraum", 3.5));
    assert.ok(active("drivers", 6) && !active("hohlraum", 6));
  }
  if (id === "hybrid-ignition" || id === "pulsed-power") {
    assert.ok(paths("field").some(p => p.closed), "Missing azimuthal pinch field");
    assert.ok(meshes("liner").some(m => m.geometry.type === "CylinderGeometry"));
    if (id === "hybrid-ignition")
      assert.ok(meshes("target").some(m => m.geometry.type === "CylinderGeometry" && m.geometry.parameters.openEnded),
        "FLARE must show a cylindrical shell");
    if (ids.has("coils")) {
      assert.ok(paths("coils").some(p => !p.closed && p.getPoint(0).y < 0 && p.getPoint(1).y > 0),
        "MagLIF needs an axial field through the fuel");
    }
    for (const ray of [...rays("heating"), ...rays("ignition")])
      assert.ok(!intersects(ray, meshes("target").filter(m => m.userData.layer === "structure")),
        `${id}: axial access blocked`);
  }
  if (
    id === "z-pinch" ||
    ["direct-laser", "indirect-laser", "hybrid-laser"].includes(id)
  ) {
    for (let time = 0; time < 7; time += 0.11) {
      model.update(time);
      for (const partId of id === "z-pinch"
        ? ["plasma"]
        : ["drivers", "hohlraum"]) {
        group(partId)?.traverse((mesh) => {
          if (!mesh.userData.tracer) return;
          if (id === "z-pinch")
            assert.ok(
              Math.hypot(mesh.position.y, mesh.position.z) +
                mesh.geometry.parameters.radius <=
                0.13,
              "Z-pinch: shear tracer lies outside plasma column",
            );
          else
            assert.ok(
              mesh.position.length() >= meshes("target")[0].geometry.parameters.radius - 1e-9,
              `${id}: drive path continues inside the capsule`,
            );
        });
      }
    }
  }
  if (id === "electrostatic") {
    const lines = paths("field");
    assert.ok(lines.length, "electrostatic: missing magnetic field");
    assert.ok(
      lines.every((p) => !p.closed),
      "electrostatic: magnetic lines must pass along chamber, not orbit cathode",
    );
    const arrows = group("field").children.filter(
      (m) => m.geometry.type === "ConeGeometry",
    );
    assert.ok(arrows.length);
    for (const arrow of arrows)
      assert.ok(
        new Vector3(0, 1, 0)
          .applyQuaternion(arrow.quaternion)
          .dot(arrow.position) < 0,
        "electrostatic: electric field must point toward negative cathode",
      );
  }
  const geometries = new Set(),
    materials = new Set();
  model.root.traverse((o) => {
    if (!o.isMesh) return;
    assert.ok(ids.has(o.userData.partId), `${id}: unselectable mesh`);
    geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      materials.add(m);
    for (const v of o.geometry.attributes.position.array)
      assert.ok(Number.isFinite(v), `${id}: nonfinite vertex`);
  });
  let freedGeometry = 0,
    freedMaterials = 0;
  for (const g of geometries)
    g.addEventListener("dispose", () => freedGeometry++);
  for (const m of materials)
    m.addEventListener("dispose", () => freedMaterials++);
  model.dispose();
  assert.equal(freedGeometry, geometries.size, `${id}: geometry leak`);
  assert.equal(freedMaterials, materials.size, `${id}: material leak`);
  assert.equal(model.root.children.length, 0);
  cases++;
}
assert.ok(
  loopFieldDirection(0, 0).y > 0.99,
  "Dipole field points through the ring bore",
);
assert.ok(
  loopFieldDirection(2.2, 0).y < -0.99,
  "Dipole field returns outside the ring",
);
for (const a of approaches) validate(a.id);
validate("direct-laser", { fastIgnition: true });
for (const e of data.entities) {
  const options = getEntityReactorOptions(e);
  if (options) {
    validate(options.id, options);
    models++;
  } else {
    const c = getInfrastructureContent(e);
    assert.ok(c?.stages.length);
    assert.ok(c.stages.every((s) => s.name && s.text));
    infrastructure++;
  }
}
const thea = data.entities.find((e) => e.canonicalId === "thea");
assert.equal(getEntityReactorOptions(thea).variant, "planar_coil_stellarator");
const generalFusion = data.entities.find(
  (e) => e.canonicalId === "general_fusion",
);
const lm26Options = getEntityReactorOptions(generalFusion);
const lm26 = buildReactor(lm26Options.id, lm26Options);
assert.equal(
  lm26.parts.find((p) => p.id === "drivers").object.userData.driverType,
  "theta-pinch",
);
assert.ok(!lm26.parts.some((p) => p.id === "blanket"));
assert.equal(
  getReactorContent(lm26Options.id, lm26Options).parts.find(
    (p) => p.id === "drivers",
  ).name,
  "Theta-pinch compression coils",
);
for (const mesh of lm26.parts.find((p) => p.id === "plasma").object.children) {
  const vertices = mesh.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++)
    assert.ok(
      Math.hypot(vertices.getX(i), vertices.getZ(i)) > 0.3,
      "LM26: toroidal plasma must leave space for the central shaft",
    );
}
lm26.dispose();
console.log(
  `PASS: ${cases} 3D configurations, ${models} organization models, ${infrastructure} infrastructure views; part/source/connection integrity, experimental exclusions, animation boundaries, noncontracting assembly separation, closed surfaces/coils, field topology, target-path boundaries and disposal.`,
);
