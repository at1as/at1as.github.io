// The six illustrations use one scale for labels, and one symbol per particle.
// Fuel illustrations also appear in a dialog, with their own gradient IDs.
import { massBeforeU, massAfterU, massDifferenceU, reactionEnergyMeV } from "./reaction-physics.js?v=a1261bb9";
import { renderPowerCycle } from "./reaction-power.js?v=0eeb66c3";

const orange = "#ffb17b", blue = "#91dafa", paper = "#f4f6f4", silver = "#c0d2de";
const label = (x, y, value, size = 24, color = paper, weight = 550) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${value}</text>`;

export const particlePaints = prefix => `
  <radialGradient id="${prefix}-proton" cx=".32" cy=".23" r=".78">
    <stop stop-color="#ffdaa4"/><stop offset=".36" stop-color="#ff9853"/>
    <stop offset=".75" stop-color="#c55024"/><stop offset=".93" stop-color="#933517"/><stop offset="1" stop-color="#dc713f"/>
  </radialGradient>
  <radialGradient id="${prefix}-neutron" cx=".32" cy=".23" r=".78">
    <stop stop-color="#e0f8ff"/><stop offset=".38" stop-color="#89c6e3"/>
    <stop offset=".78" stop-color="#42799c"/><stop offset=".94" stop-color="#284f70"/><stop offset="1" stop-color="#5593b8"/>
  </radialGradient>`;
const paints = `<defs>
  ${particlePaints("dt")}
  <radialGradient id="dt-glow">
    <stop stop-color="#fff3bb"/><stop offset=".14" stop-color="#ffaf56"/>
    <stop offset=".38" stop-color="#fa692f" stop-opacity=".55"/><stop offset="1" stop-color="#dc4812" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="dt-metal" x2="0" y2="1">
    <stop stop-color="#6891a9"/><stop offset=".16" stop-color="#d6e6ef"/>
    <stop offset=".39" stop-color="#82a6bc"/><stop offset=".83" stop-color="#29475d"/><stop offset="1" stop-color="#68879b"/>
  </linearGradient>
  <linearGradient id="dt-copper" x2="0" y2="1">
    <stop stop-color="#b7592c"/><stop offset=".25" stop-color="#ffbe7c"/>
    <stop offset=".7" stop-color="#a24723"/><stop offset="1" stop-color="#71341e"/>
  </linearGradient>
</defs>`;

const particles = {
  D: [["p", -.81, .13], ["n", .81, -.13]],
  T: [["n", 0, -.88], ["n", .83, .56], ["p", -.83, .56]],
  He: [["n", -.78, -.82], ["p", .78, -.82], ["p", -.78, .82], ["n", .78, .82]],
  He3: [["p", 0, -.88], ["n", .83, .56], ["p", -.83, .56]],
  B11: [
    ["n", -.8, -2.05], ["p", .8, -2.05],
    ["n", -2.4, -.7], ["p", -.8, -.7], ["n", .8, -.7], ["n", 2.4, -.7],
    ["p", -1.6, .7], ["n", 0, .7], ["p", 1.6, .7],
    ["n", -.8, 2.05], ["p", .8, 2.05],
  ],
  p: [["p", 0, 0]],
  n: [["n", 0, 0]],
};
export function nucleus(type, x, y, r, prefix = "dt") {
  return `<g transform="translate(${x} ${y}) scale(${r})">${particles[type].map(([kind, dx, dy]) => {
    const proton = kind === "p";
    return `<g transform="translate(${dx} ${dy})">
      <circle r="1" stroke="${proton ? "#ffc090" : "#b4e7ff"}" stroke-width=".038" fill="url(#${prefix}-${proton ? "proton" : "neutron"})"/>
      ${proton && r >= 13 ? '<path d="M-.36 0H.36M0-.36V.36" stroke="#692b14" stroke-width=".12" stroke-linecap="round"/>' : ""}
    </g>`;
  }).join("")}</g>`;
}

export function fuelPairDrawing(name) {
  const [a, b] = name.split("-");
  if (!Object.hasOwn(particles, a) || !Object.hasOwn(particles, b)) return "";
  const prefix = "fuel-" + name;
  return `<svg viewBox="0 0 216 112" aria-hidden="true" class="fuel-pair">
    <defs>${particlePaints(prefix)}</defs>
    ${nucleus(a, 51, 56, 21, prefix)}
    <path d="M99 56h18m-9-9v18" stroke="#c0d2de" stroke-width="3" stroke-linecap="round"/>
    ${nucleus(b, 165, 56, b === "B11" ? 13 : 21, prefix)}
  </svg>`;
}

// A section through the blanket. Each segment has a plasma-facing tile,
// a copper backing and two coolant channels. Repeated in the steam cycle.
function blanket(x, y, scale) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${[-2, -1, 0, 1, 2].map(i => `<g transform="rotate(${i * 8} -224 0)" stroke="#182b3b" stroke-width="1.2">
      <path d="M0 -15 82 -21V21L0 15Z" fill="url(#dt-metal)"/>
      <path d="M6 -15 17 -16V16L6 15Z" fill="url(#dt-copper)"/>
      <path d="M0 -15H6V15H0Z" fill="#ffaf6c" stroke="#ffda98"/>
      <path d="M23 -12 72 -15V15L23 12Z" fill="#304e63"/>
      <circle cx="36" r="9" fill="url(#dt-copper)" stroke="#ffba83"/>
      <circle cx="59" r="9" fill="#295775" stroke="#7dcae5"/>
      <path d="M36 -5a5 5 0 0 0-5 5m28 -5a5 5 0 0 0-5 5" stroke="#ffe9cb" fill="none"/>
    </g>`).join("")}
  </g>`;
}

function fuel() {
  return `${nucleus("D", 151, 95, 40)}${nucleus("T", 449, 95, 40)}
    ${label(300, 110, "+", 46, silver, 350)}
    ${label(151, 197, "Deuterium", 30)}${label(449, 197, "Tritium", 30)}
    ${[151, 449].map((x, i) => `<text x="${x}" y="234" font-size="23">
      <tspan fill="${orange}">1 proton</tspan><tspan fill="${silver}"> · </tspan><tspan fill="${blue}">${i ? "2 neutrons" : "1 neutron"}</tspan>
    </text>`).join("")}`;
}

function conditions() {
  return `<path d="M199 39V231M401 39V231" stroke="#344856"/>
    <g fill="none" stroke-width="2.5" stroke-linecap="round">
      <path d="M24 56 75 84M27 66 69 89M40 55 78 76" stroke="${orange}"/>
      <path d="M171 142 125 113M165 148 120 119M173 132 129 107" stroke="${blue}"/>
    </g>
    ${nucleus("D", 78, 84, 11)}${nucleus("T", 128, 116, 11)}
    ${[[254,55],[309,48],[353,72],[235,103],[280,92],[323,102],[363,121],[265,143],[313,147]]
      .map(([x,y], i) => nucleus(i % 2 ? "D" : "T", x, y, 9)).join("")}
    <g transform="rotate(-18 501 100)">
      <ellipse cx="501" cy="100" rx="95" ry="64" fill="url(#dt-glow)"/>
      ${[0, 1, 2, 3, 4].map(i => `<ellipse cx="501" cy="100" rx="${41+i*11}" ry="${18+i*9}"
        fill="none" stroke="${i < 2 ? orange : blue}" stroke-width="${2.4-i*.32}" opacity="${1-i*.12}"/>`).join("")}
    </g>
    ${["Temperature", "Density", "Confinement"].map((name, i) =>
      label(100 + 200*i, 199, name, 25) + label(100 + 200*i, 233,
        ["Faster nuclei", "More collisions", "Slower heat loss"][i], 21, silver, 400)).join("")}`;
}

const before = massBeforeU.toFixed(6), after = massAfterU.toFixed(6);
const difference = massDifferenceU.toFixed(6), energy = reactionEnergyMeV.toFixed(1);

function products() {
  return `${label(141, 35, `${before} u`, 24, silver)}${label(463, 35, `${after} u`, 24, silver)}
    <path d="M29 55V48H254V55 M348 55V48H572V55" fill="none" stroke="#597080" stroke-width="2"/>
    ${nucleus("D", 80, 100, 20)}${nucleus("T", 212, 100, 20)}
    ${nucleus("He", 385, 100, 20)}${nucleus("n", 528, 100, 20)}
    ${label(148, 111, "+", 35, silver, 400)}${label(456, 111, "+", 35, silver, 400)}
    <path d="M263 100H326m-13-12 13 12-13 12" stroke="${silver}" fill="none" stroke-width="3"/>
    ${label(80, 172, "Deuterium", 25)}${label(212, 172, "Tritium", 25)}
    ${label(385, 172, "Helium-4", 25)}${label(528, 172, "Neutron", 25)}
    <path d="M30 195H570" stroke="#405466"/>
    ${label(300, 239, `Δm = ${difference} u   →   ${energy} MeV`, 28, orange)}`;
}

function capture() {
  return `<ellipse cx="176" cy="149" rx="205" ry="77" fill="url(#dt-glow)" opacity=".73"/>
    <path d="M32 183Q179 239 348 181 M38 115Q179 65 348 112" stroke="#f88749" fill="none" opacity=".45"/>
    ${blanket(484, 130, .74)}
    <path d="M212 150Q136 76 85 128Q58 171 130 184" fill="none" stroke="${orange}" stroke-width="4" class="cycle-flow"/>
    <path d="M122 174 132 184 119 190" fill="none" stroke="${orange}" stroke-width="4"/>
    <path d="M212 150H470" stroke="${blue}" stroke-width="4" class="cycle-flow"/>
    <path d="M458 141 472 150 458 159" fill="none" stroke="${blue}" stroke-width="4"/>
    <circle cx="212" cy="150" r="47" fill="url(#dt-glow)"/>
    ${nucleus("He", 124, 110, 15)}${nucleus("n", 336, 150, 17)}
    ${label(124, 32, "Helium-4", 25)}${label(336, 32, "Neutron", 25)}${label(510, 32, "Blanket", 25)}
    ${label(124, 66, "3.5 MeV · 20%", 22, orange)}${label(336, 66, "14.1 MeV · 80%", 22, blue)}
    ${label(161, 244, "Heats the plasma", 23, orange)}${label(477, 244, "Heat + tritium", 23, blue)}`;
}

export function renderReaction(stage) {
  const drawings = [fuel, conditions, products, capture, () => renderPowerCycle(false, blanket), () => renderPowerCycle(true, blanket)];
  const descriptions = [
    "Deuterium has one proton and one neutron. Tritium has one proton and two neutrons. Orange with a plus sign indicates a proton. Blue indicates a neutron.",
    "Higher temperature means faster nuclei, higher density means more frequent collisions, and better confinement slows heat loss.",
    `Deuterium and tritium fuse into helium-4 with two protons and two neutrons, plus one free neutron. Mass falls from ${before} u to ${after} u. The difference of ${difference} u releases ${energy} MeV.`,
    "Helium-4 carries 3.5 MeV into the plasma. The neutron carries 14.1 MeV into the blanket, about 80% of the energy.",
    "Blanket heat passes through a heat exchanger. Steam drives a turbine and generator. Cooling removes waste heat.",
    "The generator supplies the plant’s own systems first. The grid receives the remaining electricity.",
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 266" text-anchor="middle" role="img" aria-label="${descriptions[stage]}">
    ${paints}${drawings[stage]()}
  </svg>`;
}
