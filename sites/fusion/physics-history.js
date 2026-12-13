import { physicsHistory, physicsProjections, historyCsv } from "./physics-history-data.js?v=4c4b2aa6";
import { atlasFamilyLabel } from "./atlas-metadata.js?v=25096282";

const powers = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const ten = n => "10" + [...String(n)].map(d => powers[d]).join("");
const scientific = value => {
  const [coefficient, exponent] = value.toExponential().split("e");
  return coefficient + " × " + ten(+exponent);
};

// Hold nτ fixed to isolate the reciprocal relationship. The intermediate
// densities do not specify a confinement method or predict ignition.
export function densityExample(exponent) {
  const unit = Math.ceil((exponent - 20) / 3);
  const units = ["s", "ms", "μs", "ns", "ps"];
  return { density: ten(exponent), time: 10 ** (20 + 3 * unit - exponent), unit: units[unit] };
}

export function mountDensityScale(input) {
  const ends = document.querySelectorAll("[data-density]");
  function update() {
    const exponent = +input.value;
    const { density, time, unit } = densityExample(exponent);
    document.getElementById("lawson-density").textContent = density + " / m³";
    document.getElementById("lawson-time").textContent = time + " " + unit;
    input.setAttribute("aria-valuetext", `10 to the power ${exponent} ions per cubic meter, ${time} ${unit} required`);
    ends.forEach(button => button.setAttribute("aria-pressed", String(+button.dataset.density === exponent)));
  }
  ends.forEach(button => button.onclick = () => {
    input.value = button.dataset.density;
    update();
  });
  input.oninput = update;
  update();
}

const ignitionId = "nif-2021-08-08";
const families = ["magnetic", "inertial"];
const colors = {
  "Tokamak": "#28604f", "Spherical tokamak": "#277d8f", "Stellarator": "#4d55a1",
  "Pinch": "#955627", "Mirror": "#6e7421", "Field-reversed configuration": "#785481",
  "Laser direct drive": "#ba6056", "Laser indirect drive": "#a0391c",
};
const approaches = Object.keys(colors);
const markFor = p => p.projected ? "◇" : p.family === "magnetic" ? "●" : "▲";
const prettyDate = d => d.length === 4 ? d : new Date(d).toLocaleDateString("en-GB",
  { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pointName = p => `${p.facility} · ${prettyDate(p.date)}${p.projected ? " · projected" : ""}`;

// The source is a selection, so the envelope is a best-so-far within the
// displayed sample only. Keep every point, including lower subsequent shots.
export function improvements(points) {
  let best = 0;
  return points.filter(p => {
    if (p.projected || p.triple <= best) return false;
    best = p.triple;
    return true;
  });
}

const yearValue = p => p.date.length === 4 ? p.year :
  p.year + (Date.parse(p.date) - Date.UTC(p.year, 0)) /
    (Date.UTC(p.year + 1, 0) - Date.UTC(p.year, 0));
const pct = v => v.toFixed(4) + "%";

// Use CSS pixels for marks and labels, and percentages for coordinates.
// This keeps all observations at their measured positions at every width.
export function historyPlot(rows, selected, timeline, projections) {
  const xmin = timeline ? 1955 : Math.log10(0.05);
  const xmax = timeline ? (projections ? 2042 : 2026) : Math.log10(70);
  const ymin = timeline ? 13.65 : 14;
  const ymax = timeline ? 22.8 : 22;
  const x = n => 100 * (n - xmin) / (xmax - xmin);
  const y = n => 100 * (ymax - n) / (ymax - ymin);
  const px = p => pct(x(timeline ? yearValue(p) : Math.log10(p.temperature)));
  const py = p => pct(y(Math.log10(timeline ? p.triple : p.lawson)));
  const ticks = timeline ? [1960, 1970, 1980, 1990, 2000, 2010, 2020, ...(projections ? [2030, 2040] : [])]
    : [0.1, 0.3, 1, 3, 10, 30];
  const vertical = ticks.map((t,i) => {
    const pos = pct(x(timeline ? t : Math.log10(t)));
    return `<g class="${i % 2 ? "fine-tick" : ""}"><line x1="${pos}" x2="${pos}" y2="100%"/>
      <text x="${pos}" y="100%" dy="19" text-anchor="middle">${t}</text></g>`;
  }).join("");
  const horizontal = Array.from({length:9}, (_,i) => {
    const pos = pct(y(14+i));
    return `<line y1="${pos}" y2="${pos}" x2="100%"/><text x="-9" y="${pos}" dy="4" text-anchor="end">${ten(14+i)}</text>`;
  }).join("");
  let lines = "";
  if (timeline) {
    for (const design of approaches) {
      const best = improvements(rows.filter(p => p.approach === design));
      for (let i = 1; i < best.length; i++) {
        const a = best[i-1], b = best[i];
        lines += `<g stroke="${colors[design]}" opacity=".58">
          <line x1="${px(a)}" y1="${py(a)}" x2="${px(b)}" y2="${py(a)}"/>
          <line x1="${px(b)}" y1="${py(a)}" x2="${px(b)}" y2="${py(b)}"/></g>`;
      }
    }
  } else {
    // A line of constant triple product, clipped in log space. It is not a
    // gain contour. Pass through the measured pair despite source rounding.
    const product = Math.log10(selected.lawson * selected.temperature);
    const start = Math.max(xmin, product - ymax), end = Math.min(xmax, product - ymin);
    lines = `<line x1="${pct(x(start))}" x2="${pct(x(end))}" y1="${pct(y(product-start))}" y2="${pct(y(product-end))}"
      stroke="#596e61" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  }
  const dots = rows.map(p => {
    const point = p.projected
      ? '<path d="M0 -7 7 0 0 7 -7 0Z" fill="#fffef9" stroke="#172e41" stroke-width="2"/>'
      : p.family === "inertial" ? '<path d="M0 -6 6 5 -6 5Z"/>' : '<circle r="4.6"/>';
    return `<g data-point="${p.id}" style="transform:translate(${px(p)},${py(p)})">
      <title>${pointName(p)}</title>
      <circle r="12" fill="transparent"/>
      <g fill="${colors[p.approach]}" stroke="#fffef9" stroke-width="1">${point}</g></g>`;
  }).join("");
  // Keep the caption above the plot so it cannot obscure another observation.
  const cx = px(selected), cy = py(selected);
  const anchor = parseFloat(cx) < 34 ? "start" : parseFloat(cx) > 66 ? "end" : "middle";
  const guide = `<line x1="${cx}" x2="${cx}" y1="-6" y2="${cy}" stroke="#596e61" stroke-dasharray="2 3"/>`;
  const label = `<g class="selected-observation">
    <circle cx="${cx}" cy="${cy}" r="9" stroke="#182630" stroke-width="1.6" fill="none"/>
    <text text-anchor="${anchor}" x="${cx}" y="-11">${selected.facility} · ${prettyDate(selected.date)}</text></g>`;
  return `<g class="plot-grid">${vertical}${horizontal}</g>${lines}${guide}${dots}${label}`;
}

export function mountPhysicsHistory(root, { esc, citations, sourceUrl }) {
  const query = s => root.querySelector(s);
  const csv = new Blob([historyCsv(sourceUrl)], { type: "text/csv;charset=utf-8" });
  document.getElementById("physics-download").href = URL.createObjectURL(csv);
  const familyOptions = families.map(f => {
    const name = atlasFamilyLabel(f);
    const designs = approaches.filter(a => physicsHistory.some(p => p.family === f && p.approach === a));
    return `<optgroup label="${name}"><option value="${f}">All · ${name}</option>
      ${designs.map(a => `<option>${a}</option>`).join("")}</optgroup>`;
  }).join("");
  root.innerHTML = `
    <div class="progress-controls">
      <div class="segmented" role="group" aria-label="Physics chart">
        <button type="button" data-chart="lawson">Lawson diagram</button>
        <button type="button" data-chart="triple">Triple product over time</button>
      </div>
      <select aria-label="Filter physics results by confinement family or design" id="progress-filter">
        <option value="">All approaches</option>${familyOptions}
      </select>
      <label class="projection-toggle"><input type="checkbox" id="progress-projections"> Show SPARC and ITER projections</label>
    </div>
    <p class="plot-guide" id="progress-guide"></p>
    <div class="progress-layout">
      <div class="progress-plot">
        <div class="progress-axis" id="vertical-axis"></div>
        <svg id="progress-svg" role="img" aria-describedby="progress-guide"></svg>
        <div class="progress-axis" id="horizontal-axis"></div>
        <div class="progress-playback">
          <button type="button" id="progress-play">Play ▷</button>
          <input type="range" step="1" id="progress-year" aria-label="Show experiments through year">
          <output for="progress-year" id="progress-until"></output>
        </div>
        <div class="progress-key"></div>
        <div id="progress-count"></div>
      </div>
      <div class="progress-inspector">
        <label>Inspect a point<select id="progress-point"></select></label>
        <div id="point-details" aria-live="polite" aria-atomic="true"></div>
      </div>
    </div>
    <div class="shot-comparison">
      <div><strong>Why did only one shot ignite?</strong>
      Two 2021 shots at the National Ignition Facility (NIF) had the same triple product to two significant figures. In August the hot spot was twice as hot as in February. The higher temperature made fusion likely enough for the burn to spread, even though density × time was less than half as large.</div>
      <div class="learning-actions">
        <button type="button" data-shot="nif-2021-02-20">20 Feb</button>
        <button type="button" data-shot="${ignitionId}">8 Aug</button>
        <button type="button" id="follow-gain">See target gain →</button>
      </div>
    </div>`;

  const chart = query("#progress-svg"), point = query("#progress-point");
  const filter = query("#progress-filter"), projections = query("#progress-projections");
  const year = query("#progress-year"), play = query("#progress-play");
  let timeline = false, timer = null, selectedId = ignitionId;
  const matches = p => !filter.value || p.family === filter.value || p.approach === filter.value;
  function pause() {
    clearInterval(timer);
    timer = null;
    play.textContent = "Play ▷";
    query("#point-details").setAttribute("aria-live", "polite");
  }
  function render() {
    const measurements = physicsHistory.filter(p => matches(p) && p.year <= +year.value);
    const designs = projections.checked ? physicsProjections.filter(matches) : [];
    const rows = [...measurements, ...designs];
    const current = rows.find(p => p.id === selectedId) || measurements.at(-1);
    selectedId = current.id;
    const projected = designs.length > 0;
    const name = timeline ? "Triple product" : "Lawson parameter";
    query("#vertical-axis").textContent = timeline ? "Triple product · keV s/m³" : "Density × time · s/m³";
    query("#horizontal-axis").textContent = timeline ? "Year" : "Ion temperature · keV";
    query("#progress-guide").innerHTML = timeline
      ? "The <strong>triple product</strong> is density × time × ion temperature. Each step marks a new high for that approach in this sample. One division up means a tenfold increase."
      : "The <strong>triple product</strong> is density × time × ion temperature. The dashed line connects conditions with approximately the same triple product. Both axes use logarithmic scales.";
    const count = `${measurements.length} ${measurements.length === 1 ? "result" : "results"} through ${year.value}`;
    query("#progress-count").textContent = count + (projected ? " · ◇ SPARC and ITER projections from the 2025 study" : "");
    query("#progress-until").textContent = year.value;
    chart.setAttribute("aria-label", `${name} for ${query("#progress-count").textContent}. Use Inspect a point for individual values.`);
    chart.innerHTML = historyPlot(rows, current, timeline, projected);
    point.innerHTML = rows.map(p => `<option value="${p.id}">${esc(pointName(p))}</option>`).join("");
    point.value = current.id;
    const heading = current.projected ? "Projection from the 2025 study" : current.approach;
    const shot = current.projected || current.shot === "Unknown" ? "" : current.shot;
    query("#point-details").innerHTML = `
      <p class="point-approach"><span style="color:${colors[current.approach]}">${markFor(current)}</span>
        ${esc(heading)}${shot ? " · " + esc(shot) : ""}</p>
      <dl>
        <div><dt>Ion temperature</dt><dd>${current.temperature} keV</dd></div>
        <div><dt>Density × time</dt><dd>${scientific(current.lawson)} s/m³</dd></div>
        <div><dt>Triple product</dt><dd>${scientific(current.triple)} keV s/m³</dd></div>
      </dl>
      ${current.note ? `<p>${esc(current.note)}</p>` : ""}
      <div class="point-source">Table ${current.table} · ${citations(current.sourceIds)}</div>
      ${current.entityId ? `<button type="button" class="point-link" data-entity="${esc(current.entityId)}">${esc(current.facility)} field notes ↗</button>` : ""}`;
    root.querySelectorAll("[data-shot]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.shot === current.id)));
    root.querySelectorAll("[data-chart]").forEach(b => {
      const active = (b.dataset.chart === "triple") === timeline;
      b.setAttribute("aria-pressed", String(active));
      b.classList.toggle("active", active);
    });
  }
  let lastTap;
  function select(id) {
    pause();
    lastTap = null;
    selectedId = id;
    render();
  }
  function setFamily(id) {
    const sample = physicsHistory.filter(matches);
    year.min = sample[0].year;
    year.max = sample.at(-1).year;
    year.value = year.max;
    query(".progress-key").innerHTML = approaches.map(a => {
      const row = sample.find(p => p.approach === a);
      return row ? `<span><b style="color:${colors[a]}">${markFor(row)}</b> ${a}</span>` : "";
    }).join("");
    projections.disabled = !physicsProjections.some(matches);
    if (projections.disabled) projections.checked = false;
    select(id);
  }
  filter.onchange = () => setFamily("");
  projections.onchange = () => select(selectedId);
  point.onchange = () => select(point.value);
  year.oninput = () => select("");
  // Many observations are closer than a fingertip. Pick the nearest first,
  // then allow repeated taps to inspect the rest without moving any data.
  chart.addEventListener("click", ({ clientX, clientY }) => {
    const near = [...chart.querySelectorAll("[data-point]")].map(el => {
      const box = el.getBoundingClientRect();
      const distance = Math.hypot(box.x + box.width / 2 - clientX, box.y + box.height / 2 - clientY);
      return { id: el.dataset.point, distance };
    }).filter(p => p.distance <= 12).sort((a, b) => a.distance - b.distance);
    if (!near.length) return;
    const repeated = lastTap && Math.hypot(clientX - lastTap.x, clientY - lastTap.y) < 6;
    const next = repeated ? near.findIndex(p => p.id === selectedId) + 1 : 0;
    select(near[next % near.length].id);
    lastTap = { x: clientX, y: clientY };
  });
  root.querySelectorAll("[data-chart]").forEach(b => b.onclick = () => {
    timeline = b.dataset.chart === "triple";
    select(selectedId);
  });
  root.querySelectorAll("[data-shot]").forEach(b => b.onclick = () => {
    timeline = false;
    filter.value = "Laser indirect drive";
    setFamily(b.dataset.shot);
    query(".progress-plot").scrollIntoView({ block: "nearest" });
  });
  play.onclick = () => {
    if (timer) return pause();
    if (year.value === year.max) year.value = year.min;
    play.textContent = "Pause Ⅱ";
    query("#point-details").setAttribute("aria-live", "off");
    selectedId = "";
    render();
    timer = setInterval(() => {
      const next = physicsHistory.find(p => matches(p) && p.year > +year.value);
      if (!next) return pause();
      year.value = next.year;
      selectedId = "";
      if (year.value === year.max) pause();
      render();
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 1400 : 620);
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause() });
  root.closest("details").addEventListener("toggle", e => { if (!e.target.open) pause() });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause() }).observe(root);
  setFamily(ignitionId);
}
