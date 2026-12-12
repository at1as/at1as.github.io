import { balance } from "./model.js?v=e68462d3";
import { targetsPerDay } from "./learning-guide.js?v=04f66d83";

// Both teaching cases have identical plasma performance and thermal conversion.
export const efficiencyExamples = [0.5, 0.25].map(efficiency => ({
  efficiency,
  ...balance({ mode: "continuous", gain: 10, heating: 50, energy: 0, rate: 0,
    driver: efficiency, capture: 1, thermal: 0.4, aux: 50 }),
}));

function art(label, drawing, caption, viewBox = "0 0 400 300") {
  return `<figure class="engineering-art"><svg viewBox="${viewBox}" font-family="Inter, Arial, sans-serif" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${drawing}</svg><figcaption>${caption}</figcaption></figure>`;
}
function plasma() {
  const nuclei = [[134,116,10],[201,94,11],[254,132,9],[178,168,11],[242,196,11],[112,188,8],[282,174,8],[216,144,9]];
  const electrons = [[96,120],[166,80],[286,98],[308,148],[154,212],[204,224],[88,158],[204,118]];
  return art("Illustration of confined nuclei and electrons in a plasma, with heat escaping outward; schematic", `
    <defs>
      <radialGradient id="engineering-plasma-glow"><stop stop-color="#ff9946" stop-opacity=".5"/><stop offset=".68" stop-color="#f36c28" stop-opacity=".22"/><stop offset="1" stop-color="#ed6b25" stop-opacity="0"/></radialGradient>
      <radialGradient id="eng-ion" cx=".33" cy=".25" r=".77">
        <stop stop-color="#ffe4be"/><stop offset=".52" stop-color="#fd984f"/><stop offset="1" stop-color="#aa481f"/>
      </radialGradient>
      <marker id="eng-loss" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 7 4 1 7" fill="none" stroke="#e89a6f" stroke-width="1.6"/></marker>
    </defs>
    <ellipse cx="200" cy="148" rx="165" ry="120" fill="url(#engineering-plasma-glow)"/>
    <g fill="none" stroke="#83d8ff" stroke-width="1.7" transform="rotate(-12 200 148)">
      ${[0,1,2,3,4].map(i => `<ellipse cx="200" cy="148" rx="${70+20*i}" ry="${33+13*i}" opacity="${.22+i*.12}"/>`).join("")}
    </g>
    <g fill="none" stroke="#ffb683" stroke-width="2.6" stroke-dasharray="5 4" marker-end="url(#eng-loss)">
      <path d="M292 91 350 49"/>
      <path d="M312 186 364 210"/>
      <path d="M98 92 48 60"/>
    </g>
    <text x="337" y="35" text-anchor="middle" fill="#ffb683" font-size="18" font-weight="600">Heat loss</text>
    ${nuclei.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#eng-ion)" stroke="#ffab72"/>`).join("")}
    ${electrons.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.5" fill="#9bd5e6"/>`).join("")}
    <g fill="#e3edf2" font-size="17">
      <circle cx="32" cy="274" r="6" fill="#ffac74"/><text x="45" y="280">Nuclei</text>
      <circle cx="134" cy="274" r="4" fill="#9bd5e6"/><text x="146" y="280">Electrons</text>
      <path d="M258 274h21" stroke="#83d8ff" stroke-width="2"/><text x="287" y="280">Field lines</text>
    </g>
  `, "Magnetic fields guide charged particles. Heat still escapes from the confined plasma.");
}
function efficiencyComparison() {
  return `<figure class="engineering-example"><figcaption>Same 500 MW fusion output, opposite grid result</figcaption>
    <div class="efficiency-cases">${efficiencyExamples.map(e=>`<div class="efficiency-case">
      <div class="efficiency-head"><h5>${e.efficiency*100}% heating efficiency</h5><span class="efficiency-pill ${e.net<0?"negative":""}">${e.net<0?"Deficit":"Surplus"}</span></div>
      <div class="engineering-meter"><span>Electricity generated <b>${e.gross} MW</b></span><i><em style="width:${e.gross/250*100}%"></em></i></div>
      <div class="engineering-meter demand"><span>Total plant demand <b>${e.consumption} MW</b></span><i><em style="width:${e.consumption/250*100}%"></em></i></div>
      <p class="efficiency-loads">${e.driver} MW of electricity for heating + ${e.aux} MW for other systems</p>
      <p class="efficiency-result ${e.net<0?"negative":""}"><strong>${e.net<0?"−":"+"}${Math.abs(e.net)} MW</strong><span>${e.net<0?"Needed from the grid":"Available to the grid"}</span></p>
    </div>`).join("")}</div>
    <p class="engineering-figure-note">Both examples use 500 MW of fusion power, 50 MW of plasma heating and 40% thermal efficiency. The calculation omits recovered heating and blanket gain.</p>
  </figure>`;
}
function turnaround() {
  // Illustration only. This is a repetition interval, not a shot duration
  // or a set of measured timings for the three concurrent tasks.
  const rate = 10;
  const interval = 1000 / rate;
  const pulse = x => `<g transform="translate(${x} 64)">
    <circle r="41" fill="#152e3c" stroke="url(#pulse-steel)" stroke-width="6"/>
    ${Array.from({length: 12}, (_, i) => `<g transform="rotate(${i * 30})">
      <path d="M-5 -45H5L0 0Z" fill="#68cbe8" opacity=".55"/>
      <path d="M0 -42V-9" stroke="#b3eaff" stroke-width="2"/>
      <rect x="-5" y="-48" width="10" height="9" rx="2" fill="url(#pulse-steel)" stroke="#0b1e30"/>
    </g>`).join("")}
    <circle r="38" fill="url(#pulse-fire)"/>
    <circle r="8" fill="#fffbcc"/>
  </g>`;
  return art(
    `Example laser plant at ${rate} shots per second. In the ${interval} milliseconds between pulses, the chamber clears, a new target arrives and the laser recharges.`,
    `<defs>
      <linearGradient id="pulse-steel" x2="0" y2="1">
        <stop stop-color="#cbe1f0"/><stop offset=".4" stop-color="#799fb7"/><stop offset=".8" stop-color="#335670"/><stop offset="1" stop-color="#85a9c1"/>
      </linearGradient>
      <radialGradient id="pulse-fire">
        <stop stop-color="#fff6b9"/><stop offset=".3" stop-color="#ffb161"/>
        <stop offset=".64" stop-color="#fb712f" stop-opacity=".56"/><stop offset="1" stop-color="#e5542b" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="pulse-ice" cx=".3" cy=".22" r=".82">
        <stop stop-color="#f6fbff"/><stop offset=".5" stop-color="#91c9e1"/><stop offset="1" stop-color="#204663"/>
      </radialGradient>
    </defs>
    ${pulse(76)}${pulse(404)}
    <g text-anchor="middle" fill="#f1f6fa" font-size="19" font-weight="550">
      <text x="76" y="139">Pulse</text><text x="404" y="139">Next pulse</text>
      <path d="M139 76H340m-10-7 10 7-10 7" stroke="#f6ae80" stroke-width="2" fill="none"/>
      <text x="240" y="60" font-size="35" fill="#ffb481">${interval} ms</text>
      <text x="240" y="106" fill="#c1d6e1" font-weight="400">between shots</text>
      <path d="M26 159H454" stroke="#364b5b"/>
      <!-- Chamber exhaust, cryogenic capsule, and laser power supply. -->
      <g transform="translate(86 207)">
        <path d="M19 -19a29 29 0 1 0 0 38M18 -19H35M18 19H35" stroke="url(#pulse-steel)" stroke-width="6" fill="none"/>
        <path d="M-8 0H33m-8 -7 8 7-8 7" stroke="#a3d8ee" fill="none" stroke-width="3"/>
        <g fill="#ffb37f"><circle cx="-15" cy="-10" r="3"/><circle cx="2" cy="-10" r="2.5"/><circle cx="-12" cy="12" r="3.5"/><circle cx="8" cy="11" r="2.5"/></g>
      </g>
      <g transform="translate(240 207)">
        <circle r="27" stroke="#6092ac" stroke-width="1.5" stroke-dasharray="4 4" fill="none"/>
        <path d="M-49 0H-25M26 0H34M0 -34V-24M0 24V34M-49 -7H-35M-49 7H-35" stroke="#9bd9f4" stroke-width="2"/>
        <circle r="18" fill="url(#pulse-ice)" stroke="#c9eeff" stroke-width="2"/>
      </g>
      <g transform="translate(392 207)" stroke-linejoin="round">
        <rect x="-35" y="-26" width="70" height="52" rx="6" fill="url(#pulse-steel)"/>
        <rect x="-30" y="-21" width="60" height="42" rx="4" fill="#1c374b"/>
        <path d="M-22 -12V12M-15 -12V12M15 -12V12M22 -12V12" stroke="#88bdd5" stroke-width="3"/>
        <path d="M5 -16 -8 2H0L-4 16 9 -3H2Z" stroke="#ffbe86" fill="#ffad6c" stroke-width="2"/>
      </g>
      <text x="86" y="265">Clear the<tspan x="86" dy="23">chamber</tspan></text>
      <text x="240" y="265">Inject and<tspan x="240" dy="23">track target</tspan></text>
      <text x="392" y="265">Recharge<tspan x="392" dy="23">the laser</tspan></text>
    </g>`,
    `At an illustrative ${rate} shots per second, a plant would use <strong>${targetsPerDay(rate).toLocaleString("en-US")} targets</strong> per day of continuous operation.`,
    "0 0 480 312",
  );
}
function fuelInventory() {
  return `<figure class="engineering-example fuel-inventory"><figcaption>Can the plant replace the tritium it burns?</figcaption>
    <svg viewBox="0 0 440 280" font-family="Inter, Arial, sans-serif" role="img" aria-label="Illustrative usable-fuel inventory: it stays above an operating reserve when replenishment keeps pace, but drops into a shortfall zone when replenishment lags." xmlns="http://www.w3.org/2000/svg">
      <rect x="48" y="186" width="366" height="46" fill="#ac593b" fill-opacity=".1"/>
      <path d="M48 22V232H414" fill="none" stroke="#81978a" stroke-width="1.5"/>
      <path d="M48 186H414" stroke="#ac593b" stroke-opacity=".6" stroke-dasharray="5 5"/>
      <text x="58" y="175" fill="#506358" font-weight="550">Operating reserve</text>
      <text x="58" y="216" fill="#9a4b2f">Outage risk</text>
      <path d="M50 84C108 77 131 98 184 86S278 96 327 85 370 86 406 82" fill="none" stroke="#3f7a5c" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M50 84C128 89 191 114 244 142S335 196 406 218" fill="none" stroke="#b05232" stroke-width="3.8" stroke-dasharray="8 5" stroke-linecap="round"/>
      <circle cx="406" cy="82" r="5" fill="#3f7a5c"/><text x="405" y="63" text-anchor="end" fill="#2e6449" font-weight="650">Recovery keeps pace</text>
      <circle cx="406" cy="218" r="5" fill="#b05232"/><text x="405" y="132" text-anchor="end" fill="#9a4b2f" font-weight="650">Falls behind</text>
      <text transform="translate(24 128) rotate(-90)" text-anchor="middle" fill="#486150">Usable tritium</text>
      <text x="231" y="266" text-anchor="middle" fill="#486150">Time in operation →</text>
    </svg><p class="engineering-figure-note">Illustrative fuel inventory. Even a small shortfall in breeding or recovery can eventually exhaust the reserve.</p>
  </figure>`;
}
function material() {
  // Magnified schematic of one displacement, not an atomistic simulation.
  const lattice = [0, 1, 2, 3, 4].map(row =>
    [0, 1, 2, 3, 4].map(col => {
      const x = 144 + col * 50, y = 64 + row * 42;
      return row === 2 && col === 0
        ? `<circle cx="${x}" cy="${y}" r="14" stroke-dasharray="4 3" stroke="#ffb47c" stroke-width="2" fill="none"/>`
        : `<circle cx="${x}" cy="${y}" r="12" fill="url(#wall-atom)" stroke="#b1cfde"/>`;
    }).join("")
  ).join("");
  return art("A 14.1 MeV neutron knocks an atom out of its position in a reactor wall, leaving a vacancy in the lattice.", `
    <defs>
      <radialGradient id="wall-atom" cx=".32" cy=".24" r=".77">
        <stop stop-color="#e2f1fa"/><stop offset=".5" stop-color="#83a7bb"/><stop offset="1" stop-color="#30526b"/>
      </radialGradient>
      <radialGradient id="wall-defect" cx=".32" cy=".24" r=".77">
        <stop stop-color="#ffe7cc"/><stop offset=".5" stop-color="#ffab6d"/><stop offset="1" stop-color="#bf5326"/>
      </radialGradient>
    </defs>
    <rect x="119" y="42" width="250" height="212" rx="6" fill="#182f40" stroke="#496679"/>
    <path d="M144 64H344M144 106H344M144 148H344M144 190H344M144 232H344M144 64V232M194 64V232M244 64V232M294 64V232M344 64V232" stroke="#466378" fill="none"/>
    ${lattice}
    <path d="M17 148H123m-9-7 9 7-9 7" stroke="#94dfff" stroke-width="2.5" fill="none"/>
    <circle cx="65" cy="148" r="10" fill="#94dfff" stroke="#def6ff"/>
    <path d="M160 142Q184 129 200 128m-9-6 9 6-8 7" fill="none" stroke="#ffb47c" stroke-width="2.4"/>
    <circle cx="219" cy="127" r="13" fill="url(#wall-defect)" stroke="#ffc791"/>
    <path d="M219 112V36M135 162 99 207H76" fill="none" stroke-dasharray="4 3" stroke="#ffb47c" stroke-width="1.5"/>
    <g text-anchor="middle" font-size="17" font-weight="550">
      <text x="62" y="96" fill="#94dfff">14.1 MeV<tspan x="62" dy="20">neutron</tspan></text>
      <text x="219" y="27" fill="#ffb47c">Displaced atom</text>
      <text x="66" y="231" fill="#ffb47c">Vacancy</text>
      <text x="244" y="282" fill="#e1ebf1">Wall material</text>
    </g>`, "One neutron can displace many atoms. The sketch shows one atom leaving its site in the crystal lattice.");
}
function plant() {
  const tower = (x, y) => `<g transform="translate(${x} ${y})" stroke="#a4bbca">
    <path d="M-18 0Q-12 33 -29 62Q0 76 29 62Q12 33 18 0Z" fill="url(#station-metal)"/>
    <ellipse rx="18" ry="6" fill="#20374b"/>
    <path d="M-26 55Q0 67 26 55M-17 6Q0 14 17 6" fill="none"/>
  </g>`;
  return art("Conceptual thermal fusion power station showing reactor hall, turbine hall, cooling towers and grid connection.", `
    <defs>
      <linearGradient id="station-metal">
        <stop stop-color="#52748c"/><stop offset=".32" stop-color="#bbd2df"/>
        <stop offset=".76" stop-color="#668498"/><stop offset="1" stop-color="#35546a"/>
      </linearGradient>
    </defs>
    <path d="M16 172 248 86 386 137 386 193 177 272 16 213Z" fill="#1a3143" stroke="#355165"/>
    <!-- Electrical connection behind the generating hall. -->
    <g fill="none" stroke="#b6ced8" stroke-width="2">
      <path d="M197 123 217 42 237 123M201 107h32L208 81h18l-25 26M191 62h52M187 81h60M209 62l16 19M209 81l16-19"/>
      <path d="M191 62Q155 79 123 57M187 81Q155 95 125 76" stroke-width="1.2"/>
    </g>
    ${tower(300, 74)}${tower(350, 96)}
    <g fill="none" stroke="#8cc8dc" stroke-width="4" stroke-linejoin="round">
      <path d="M287 138 244 154V179M341 163 296 180V204"/>
      <path d="M217 123 188 134V185" stroke="#96cbba"/>
    </g>
    <g stroke="#7395a9" stroke-linejoin="round">
      <path d="M37 141 99 118 164 142 102 165Z" fill="#6a8aa0"/>
      <path d="M37 141 102 165V234L37 210Z" fill="#315269"/>
      <path d="M102 165 164 142V211L102 234Z" fill="#203d51"/>
      <path d="M60 102V139a41 14 0 0 0 82 0V102Z" fill="url(#station-metal)"/>
      <ellipse cx="101" cy="102" rx="41" ry="14" fill="#91acba"/>
      <path d="M60 102C64 63 138 63 142 102Q101 124 60 102Z" fill="url(#station-metal)"/>
      <path d="M60 123Q101 146 142 123" fill="none" stroke="#d48046" stroke-width="5"/>
      <path d="M148 194 249 156 315 180 214 218Z" fill="#6a8aa0"/>
      <path d="M148 194 214 218V252L148 228Z" fill="#385a6e"/>
      <path d="M214 218 315 180V214L214 252Z" fill="#254459"/>
    </g>
    <g stroke="#ffb273" stroke-width="6">
      <path d="M49 164l42 16m-42 0 42 16M136 176V166L179 182V194" fill="none"/>
    </g>
    <path d="M223 225 306 194" stroke="#a3e1cf" stroke-width="7" stroke-dasharray="13 5"/>
    <g fill="none" stroke="#b4c9d6" stroke-width="1.4" stroke-dasharray="3 4">
      <path d="M89 38V71M269 263V226M334 51V87"/>
    </g>
    <g font-size="17" text-anchor="middle" font-weight="550" fill="#e4eef2">
      <text x="89" y="29" fill="#ffb887">Reactor hall</text><text x="217" y="29">Grid tie</text>
      <text x="334" y="43">Cooling</text><text x="269" y="284">Turbine hall</text>
    </g>`, "A thermal plant also needs turbines, cooling and a grid connection. Each adds to the cost before the plant can sell electricity.");
}

export function engineeringDiagram(theme) {
  return ({ plasma_and_fuel_physics: plasma, electrical_balance: efficiencyComparison,
    sustained_operation: turnaround, fuel_cycle: fuelInventory,
    materials_and_maintenance: material, delivery_and_economics: plant })[theme]?.() || "";
}
