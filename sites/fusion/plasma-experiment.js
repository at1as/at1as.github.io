import { nucleus, particlePaints } from "./reaction-diagrams.js?v=28ad48d6";

const controls = [
  ["temperature", "Starting temperature", ["Cooler · slower nuclei", "Medium", "Hotter · faster nuclei"], 2],
  ["density", "Fuel density", ["Low · fewer collisions", "Medium", "High · more collisions"], 1],
  ["confinement", "Energy confinement", ["Poor · high losses", "Fair", "Good · low losses"], 0],
];

// Ordinal examples of heating and cooling relative to the initial stored heat.
// No units or conversion to Q. A cooler plasma gets little alpha heating even
// when dense. At a fixed temperature, density and confinement can trade off.
export function plasmaExample(temperature, density, confinement, heaters) {
  const heating = [[1, 1, 1], [1, 2, 3], [2, 3, 4]][temperature][density];
  const cooling = [5, 4, 3][confinement];
  const external = heaters ? Math.max(0, cooling - heating) : 0;
  const sustained = heating >= cooling;
  const state = { heating, cooling, external, sustained };
  if (heaters) return {
    ...state,
    title: sustained ? "The heaters are idle." : "The heaters keep the fuel hot.",
    explanation: sustained
      ? "Helium supplies enough heat on its own. Try switching off the heaters."
      : "Helium replaces some of the escaping heat. The heaters supply the rest.",
  };
  if (sustained) return {
    ...state,
    title: "The burn continues.",
    explanation: "Helium supplies enough heat to sustain fusion on its own. Physicists call this ignition.",
  };
  return {
    ...state,
    title: "The plasma cools.",
    explanation: temperature === 0
      ? "The nuclei move too slowly for enough pairs to fuse. As the fuel cools, fusion becomes even rarer."
      : density === 0
        ? "The nuclei meet too rarely. Fewer reactions mean less helium heating, so the plasma cools further."
        : "Heat escapes faster than helium can replace it. As the nuclei slow down, fewer of them fuse.",
  };
}

// Both close-ups start with the same pair. In the second, the products
// initially travel in opposite directions. Only the charged product turns.
const tracks = [
  ["D", "M47 43L92 82Q128 110 91 143L44 185"],
  ["T", "M213 43L168 82Q132 110 169 143L216 185"],
  ["D", "M307 43L390 108"],
  ["T", "M473 43L390 108"],
  ["He", "M390 108C288 68 274 182 341 164Q362 158 350 138"],
  ["n", "M390 108L508 154"],
];

function encounters() {
  const label = (x, y, name, color = "#f4f6f4") =>
    `<text x="${x}" y="${y}" fill="${color}">${name}</text>`;
  // Faint surrounding ions give a sense of the fuel density.
  const cloud = Array.from({ length: 3 }, (_, group) =>
    `<g data-cloud="${group}">${Array.from({ length: 24 }, (_, i) => {
      const x = 12 + ((i * 137 + 47 * group) % 495);
      const y = 36 + ((i * 39 + 19 * group) % 137);
      return `<circle cx="${x}" cy="${y}" r="${2 + i % 3}" opacity=".${2 + i % 4}"/>`;
    }).join("")}</g>`).join("");
  return `<svg viewBox="0 0 520 226" font-size="22" font-weight="550" text-anchor="middle"
      role="img" aria-label="Two possible encounters. Positive deuterium and tritium nuclei usually deflect each other. In fusion, a charged helium nucleus turns in the magnetic field. A neutron exits in a straight line.">
    <defs>
      ${particlePaints("encounter")}
      <radialGradient id="encounter-heat">
        <stop stop-color="#ff944d" stop-opacity=".7"/><stop offset="1" stop-color="#ce5622" stop-opacity="0"/>
      </radialGradient>
      <marker id="encounter-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M1 1L6 4L1 7" fill="none" stroke="#cfdee9" stroke-width="1.5"/>
      </marker>
    </defs>
    <path d="M260 4V218" stroke="#3a5267"/>
    <g fill="url(#encounter-heat)" data-warmth>
      <ellipse cx="130" cy="112" rx="126" ry="92"/><ellipse cx="390" cy="112" rx="126" ry="92"/>
    </g>
    <g fill="#e4b89d">${cloud}</g>
    ${tracks.map(([name, d], i) => `<path data-orbit d="${d}" fill="none" stroke-width="3"
      stroke="${name === "He" ? "#ffb17b" : name === "n" ? "#91dafa" : "#b1c9d8"}"
      ${i === 2 || i === 3 ? "" : 'marker-end="url(#encounter-arrow)"'}/>`).join("")}
    <circle data-flash cx="390" cy="108" r="42" fill="url(#encounter-heat)"/>
    ${tracks.map(([name]) => `<g data-particle>${nucleus(name, 0, 0, 10, "encounter")}</g>`).join("")}
    ${label(47, 20, "D")}${label(213, 20, "T")}${label(307, 20, "D")}${label(473, 20, "T")}
    ${label(130, 213, "Nuclei separate")}${label(327, 213, "Helium", "#ffb17b")}${label(456, 213, "Neutron", "#91dafa")}
  </svg>`;
}

function lesson() {
  return `<p class="plasma-intro">Deuterium and tritium nuclei usually scatter because their positive charges repel. When they fuse, the charged helium nucleus slows down and heats the plasma. The neutron escapes.</p>
    <div class="plasma-layout">
      <figure>
        <div class="plasma-head"><span>Scattering · common</span><span>Fusion · rare</span></div>
        ${encounters()}
        <div class="plasma-motion">
          <button type="button" data-play-pairs>Play</button>
          <span>Slow motion. Fusion is much rarer than shown.</span>
        </div>
        <figcaption class="plasma-heat">
          <span><span class="plasma-alpha">Helium</span><span class="plasma-external"> + heaters</span></span>
          <i><b data-heating></b><b data-external></b></i>
          <span>Heat loss</span><i><b data-cooling></b></i>
        </figcaption>
      </figure>
      <div class="plasma-controls">
        <p>Switch off the heaters and improve confinement until the burn continues. What happens if you lower the density?</p>
        <div class="plasma-switch">
          <strong>External heating</strong>
          <div class="segmented" role="group" aria-label="External heating">
            <button type="button" data-heaters="on" aria-pressed="true" class="active">On</button>
            <button type="button" data-heaters="off" aria-pressed="false">Off</button>
          </div>
        </div>
        ${controls.map(([key, title, , start]) =>
          `<div class="plasma-control">
            <label for="plasma-${key}">${title}</label><span aria-hidden="true"></span>
            <input id="plasma-${key}" type="range" min="0" max="2" step="1" value="${start}">
          </div>`).join("")}
        <div class="plasma-feedback" role="status" aria-atomic="true">
          <strong></strong> <span></span>
        </div>
      </div>
    </div>
    <p class="plasma-note">Each adjustment starts a new example. The bars show illustrative heating and cooling rates relative to the plasma’s stored energy.</p>`;
}

export function mountPlasmaExperiment(host) {
  host.innerHTML = lesson();
  const find = selector => host.querySelector(selector);
  const paths = [...host.querySelectorAll("[data-orbit]")];
  const particles = [...host.querySelectorAll("[data-particle]")];
  const lengths = paths.map(path => path.getTotalLength());
  const play = find("[data-play-pairs]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let phase = 0, frame = 0, lastTime, speed, heaters = true;

  function draw(overview = false) {
    const approach = phase < .45;
    const release = (phase - .45) / .55;
    const positions = overview ? [.32, .32, .36, .36, .77, .69] :
      [phase, phase, phase / .45, phase / .45, 1 - (1 - release) ** 2, release * 2];
    particles.forEach((ion, i) => {
      const visible = overview || i < 2 || (i < 4 ? approach : !approach);
      const escaped = positions[i] > 1;
      ion.style.display = visible && !escaped ? "" : "none";
      if (!visible || escaped) return;
      const point = paths[i].getPointAtLength(lengths[i] * positions[i]);
      ion.setAttribute("transform", `translate(${point.x} ${point.y})`);
    });
    find("[data-flash]").style.opacity = overview ? 1 : Math.max(0, 1 - 6 * Math.abs(phase - .45));
  }
  function tick(time) {
    if (lastTime !== undefined) phase = (phase + Math.min(time - lastTime, 60) * speed) % 1;
    lastTime = time;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = undefined;
    play.textContent = reduced.matches ? "Next step" : "Play";
  }
  play.onclick = () => {
    if (reduced.matches) {
      phase = (phase + .25) % 1;
      draw();
    } else if (frame) {
      pause();
    } else {
      play.textContent = "Pause";
      frame = requestAnimationFrame(tick);
    }
  };
  reduced.addEventListener("change", pause);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); }).observe(find("figure"));

  function update() {
    const settings = controls.map(([key, , labels]) => {
      const input = find(`#plasma-${key}`);
      const value = input.valueAsNumber;
      input.previousElementSibling.textContent = labels[value];
      input.setAttribute("aria-valuetext", labels[value]);
      return value;
    });
    const [temperature, density] = settings;
    speed = 1 / [4900, 3600, 2500][temperature];
    find("[data-warmth]").style.opacity = [.1, .32, .6][temperature];
    host.querySelectorAll("[data-cloud]").forEach((cloud, i) => {
      cloud.style.display = i <= density ? "" : "none";
    });
    const { sustained, heating, external, cooling, title, explanation } = plasmaExample(...settings, heaters);
    find(".plasma-external").style.visibility = external ? "visible" : "hidden";
    find("[data-heating]").style.width = `${20 * heating}%`;
    find("[data-external]").style.width = `${20 * external}%`;
    find("[data-cooling]").style.width = `${20 * cooling}%`;
    const feedback = find(".plasma-feedback");
    feedback.classList.toggle("sustained", sustained && !heaters);
    feedback.classList.toggle("cooling", !sustained && !heaters);
    feedback.querySelector("strong").textContent = title;
    feedback.querySelector("span").textContent = explanation;
  }
  const buttons = host.querySelectorAll("[data-heaters]");
  for (const button of buttons) button.onclick = () => {
    heaters = button.dataset.heaters === "on";
    for (const other of buttons) {
      other.setAttribute("aria-pressed", other === button);
      other.classList.toggle("active", other === button);
    }
    update();
  };
  host.addEventListener("input", update);
  update();
  draw(true);
  pause();
}
