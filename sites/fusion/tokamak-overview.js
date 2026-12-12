// One orthographic view for the landing page, expanded key and project artwork.
// Model coordinates are [x, height, z]. The dimensions are illustrative.
export const tilt = 0.48;
const up = Math.sqrt(1 - tilt ** 2);
export const project = ([x, y, z]) => [320 + x, 194 + z * tilt - y * up];
export const ring = (t, r, height) => [r * Math.cos(t), height, r * Math.sin(t)];
export const plasma = (t, p, scale = 1) => ring(
  t, 151 + 43 * scale * Math.cos(p + 0.2 * Math.sin(p)), 56 * scale * Math.sin(p),
);
// One trip around the cross-section for every two around the machine.
export const field = (t, phase = 0) => plasma(t, t / 2 + phase, 0.94);
export const coil = (t, p) => ring(t, 151 + 76 * Math.cos(p + 0.21 * Math.sin(p)), 120 * Math.sin(p));
export const divertor = { inner: 120, outer: 171, top: -79, bottom: -90 };
export const step = Math.PI / 8;
export const coord = point => project(point).map(v => Math.round(v * 10) / 10).join(" ");

export function renderTokamakOverview() {
  // Keep the labels as text. The illustration loads once, including on browsers
  // without WebGL. The narrow dialog uses the accompanying HTML descriptions.
  const callout = (point, elbow, x, y, label, color, anchor = "start") => {
    const [cx, cy] = project(point).map(Math.round);
    return `<g fill="${color}"><path d="M${cx} ${cy}L${elbow}H${x}" fill="none" stroke="${color}" stroke-width="1.2" opacity=".8"/>
      <circle cx="${cx}" cy="${cy}" r="3.4" stroke="#101c29" stroke-width="1.6"/>
      <text x="${x}" y="${y}" text-anchor="${anchor}">${label}</text></g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tokamak-overview" viewBox="-108 -22 856 444" role="img" aria-label="Tokamak cutaway. Blue magnetic field lines wind around the orange plasma. A central solenoid stands inside the ring. The divertor sits below it.">
    <image href="./assets/tokamak.svg?v=185504f1" width="640" height="404"/>
    <g font-family="Inter,Arial,sans-serif" font-size="16" font-weight="550">
    ${callout([0, 131, 0], "320 4", 175, -4, "Central solenoid", "#f6d6b3")}
    ${callout(coil(Math.PI + step * 1.5, 1.2), "81 74", -76, 64, "Toroidal field coils", "#d9edf6")}
    ${callout(field(0.24, 0.52), "575 110", 716, 100, "Helical magnetic field", "#8ddaff", "end")}
    ${callout(plasma(0.68, 0, 0), "580 245", 716, 235, "Plasma", "#ffb685", "end")}
    ${callout(ring(1.03, divertor.outer, divertor.top), "530 373", 716, 363, "Divertor", "#99ebd4", "end")}
    <path d="M-72 265H67L${coord(plasma(2.68, 0, 0.6))}l-12 -3m12 3-7 10" fill="none" stroke="#99ebd4" stroke-width="2.6" stroke-linejoin="round"/>
    <text x="-72" y="253" fill="#99ebd4">External heating</text>
    </g>
  </svg>`;
}
