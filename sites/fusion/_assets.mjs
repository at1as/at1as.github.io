// Generate the same cutaway for the article, Projects gallery and link previews.
// Run with Node and librsvg (rsvg-convert). No browser, network or WebGL is used.
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { coil, coord, divertor, field, plasma, ring, step, tilt } from "./tokamak-overview.js";

const pi = Math.PI, tau = pi * 2;
const path = (fn, a, b, n = 40) => "M" + Array.from({ length: n + 1 }, (_, i) =>
  coord(fn(a + (b - a) * i / n))).join("L");
const gradient = (id, stops, vertical = false) =>
  `<linearGradient id="${id}" ${vertical ? 'x2="0" y2="1"' : ""}>` +
  stops.map((s, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${s}"/>`).join("") + "</linearGradient>";
const defs = `<defs>
  ${gradient("steel", ["#476379", "#d1e7ed", "#82a7bb", "#47697d", "#233d50", "#628397"], true)}
  ${gradient("solenoid", ["#673b2e", "#b8633c", "#ffd6a1", "#da8753", "#813e26", "#442c2a"])}
  ${gradient("rim", ["#25414f", "#658394", "#d3eaec", "#809eac", "#243d4d"])}
  ${gradient("edge", ["#2e7777", "#163849", "#4c938f", "#183c4a", "#245365"])}
  <radialGradient id="halo"><stop stop-color="#324151"/><stop offset="1" stop-color="#101c29" stop-opacity="0"/></radialGradient>
</defs>`;

// The inner and outer legs alternate behind and in front of the plasma.
// Split on the top and bottom of the projected coil, keeping both paths closed together.
function winding(t, inner) {
  const top = Math.atan2(105, -36 * Math.sin(t));
  const start = top + (inner ? 0 : pi);
  const route = path(p => coil(t, p), start, start + pi, 36);
  return `<g fill="none" stroke-linejoin="round">
    <path d="${route}" stroke="#0a1927" stroke-width="17"/>
    <path d="${route}" stroke="url(#steel)" stroke-width="14"/>
    <path d="${route}" stroke="#162f45" stroke-width="7.5"/>
    <path d="${route}" stroke="#76a5bd" stroke-width="3.4"/>
    <path d="${route}" stroke="#d2edf8" stroke-width="1.2" opacity=".76"/>
  </g>`;
}

function centerStack() {
  const bands = Array.from({length: 26}, (_, i) => {
    const h = -117 + i * 9.4;
    const d = path(t => ring(t, 24, h), 0, pi, 16);
    const major = i % 5 === 0;
    return `<path d="${d}" stroke="#192b36" stroke-width="${major ? 6.8 : 2.4}"/>
      <path d="${d}" stroke="${major ? "url(#rim)" : "#ffe3b8"}" stroke-width="${major ? 5.4 : 0.8}"/>`;
  }).join("");
  return `<ellipse cx="320" cy="297" rx="24" ry="11.5" fill="#466175"/>
    <rect x="296" y="79" width="48" height="218" fill="url(#solenoid)"/>
    <g fill="none">${bands}</g>
    <ellipse cx="320" cy="79" rx="24.8" ry="12" fill="#90aebb" stroke="#d4ebed" stroke-width="1.4"/>
    <ellipse cx="320" cy="79" rx="19" ry="9" fill="#2f475b"/>
    <ellipse cx="320" cy="80" rx="15" ry="7" fill="#bb7951" stroke="#ffc291" stroke-width="2"/>`;
}

function target() {
  const {inner, outer, top, bottom} = divertor;
  const lip = (r, h, a = 0, b = tau) => path(t => ring(t, r, h), a, b, 96);
  const wall = lip(outer, top, 0, pi) + lip(outer, bottom, pi, 0).replace(/^M/, "L") + "Z";
  const plates = Array.from({length: 64}, (_, i) => {
    const a = i * tau / 64;
    return `M${coord(ring(a, inner, top))}L${coord(ring(a, outer, top))}`;
  }).join("");
  return `<path d="${wall}" fill="url(#edge)" stroke="#0a1724" stroke-width="2"/>
    <path d="${lip(outer, top)}Z${lip(inner, top)}Z" fill="#215050" fill-rule="evenodd"/>
    <path d="${plates}" stroke="#102737" stroke-width="2"/>
    <path d="${lip(outer - 2, top)}${lip(inner + 2, top)}" fill="none" stroke="#8cdfc7" stroke-width="2"/>
    <path d="${lip(151, top)}" fill="none" stroke="#58aa9c" stroke-width="5" stroke-dasharray="1.5 2.5"/>`;
}

function torus(front) {
  const a = front ? 0 : pi;
  // Exact ellipse tangents keep the two halves of the luminous core joined.
  const [x, y, z] = plasma(0, 0, 0);
  const core = `M${coord([x, y, z])}A${x} ${tilt * x} 0 0 ${front ? 1 : 0} ${coord([-x, y, z])}`;
  // Layer light around a continuous magnetic axis. The two blue curves lie
  // on the same flux surface. Their rear sections show through at lower contrast.
  const glow = [[114, .075], [99, .09], [85, .10], [70, .12], [56, .13], [44, .15],
    [34, .18], [24, .20], [15, .32], [8, .7], [3.5, 1]].map(([w, opacity]) =>
      `<path d="${core}" stroke="${w < 4 ? "#fff4cb" : w < 12 ? "#ffbe6a" : "#ff6225"}" stroke-width="${w}" opacity="${opacity}"/>`).join("");
  const shell = Array.from({length: 16}, (_, i) =>
    `<path d="${path(t => plasma(t, i * tau / 16), a, a + pi, 60)}" stroke="#ffb67d" stroke-width=".95" opacity="${i % 4 ? 0.19 : 0.5}"/>`).join("");
  let lines = "";
  for (const phase of [0.52, 0.52 + pi / 2]) {
    for (const turn of [0, tau]) {
      const start = a + turn;
      const route = path(t => field(t, phase), start, start + pi, 90);
      const bright = Math.sin(start / 2 + phase + pi / 4) > 0;
      lines += `<g opacity="${bright ? 1 : .57}">
        <path d="${route}" stroke="#15394d" stroke-width="4.5"/>
        <path d="${route}" stroke="#7ddcff" stroke-width="2.4"/></g>`;
    }
  }
  return `<g fill="none">${glow}${shell}${lines}</g>`;
}

function cutaway() {
  const rear = Array.from({ length: 8 }, (_, i) => pi + (i + .5) * step);
  const sides = [step * .5, pi - step * .5];
  const legs = (angles, inner) => angles.map(t => winding(t, inner)).join("");
  return `${defs}
    <ellipse cx="320" cy="203" rx="319" ry="200" fill="url(#halo)"/>
    <ellipse cx="320" cy="373" rx="182" ry="13" fill="#06111b" opacity=".55"/>
    ${legs(rear, false)}${target()}${torus(false)}${legs(rear, true)}
    ${centerStack()}${legs(sides, true)}${torus(true)}${legs(sides, false)}`;
}

const svg = (width, height, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
const save = (name, content) => writeFileSync(new URL(name, import.meta.url), content);
const png = (markup, width) => execFileSync("rsvg-convert", ["--width", String(width)], { input: markup, maxBuffer: 4 * 1024 * 1024 });
const drawing = cutaway();
const machine = svg(640, 404, drawing);
save("assets/tokamak.svg", machine);

// Gallery title and action stay in HTML. This 16:9 image only needs the
// identity and the machine, both large enough for a two-column gallery.
const backdrop = '<rect width="1200" height="675" fill="#101c29"/>';
const gallery = svg(1200, 675, `${backdrop}
  <g transform="translate(368 54) scale(1.43)">${drawing}</g>
  <g font-family="Georgia,serif" font-size="136">
    <text x="66" y="319" letter-spacing="-6" fill="#fff6e9">Fusion</text>
    <text x="68" y="458" letter-spacing="-4" font-style="italic" fill="#ff9c68">Atlas</text>
  </g>`);
save("project-card.png", png(gallery, 1200));

// Social previews travel without the Projects page's title or description.
const social = svg(1200, 630, `${backdrop}
  <g transform="translate(476 62) scale(1.27)">${drawing}</g>
  <g font-family="Arial,sans-serif">
    <text x="65" y="143" font-size="22" letter-spacing="4" font-weight="bold" fill="#b6ced7">FUSION ATLAS</text>
    <text x="65" y="478" font-size="32" fill="#d3e0e6">Explore 15 reactor designs in 3D</text>
  </g>
  <g font-family="Georgia,serif" font-size="88" letter-spacing="-3">
    <text x="60" y="273" fill="#fff6e9">The paths to</text>
    <text x="60" y="375" font-style="italic" fill="#ff9c68">fusion power.</text>
  </g>`);
save("share-card.svg", social);
save("share-card.png", png(social, 1200));
console.log("Generated tokamak illustration and separate Projects and social previews.");
