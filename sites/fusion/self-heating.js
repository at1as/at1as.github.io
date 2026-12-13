// Ideal D–T plasma: all delivered heating is absorbed and the charged helium
// nuclei deposit their share locally. Their power is already part of fusion.
// https://www.iter.org/faqs (“What is a burning plasma?”)
const heliumShare = 0.2;
const halfHeatingQ = 1 / heliumShare;
const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function heatingComparison(p, r) {
  if (p.mode !== "continuous" || r.error || !r.delivered) return null;
  const helium = r.fusion * heliumShare;
  const gridQ = r.threshold;
  // Keep both worked examples on the same scale. More demanding plants can
  // require a gain well beyond the entire Q slider, even at full power.
  const extent = Math.max(p.gain, Math.min(gridQ ?? 0, 100));
  const maximum = [15, 25, 50, 100].find(limit => limit >= extent) ?? extent;
  return {
    helium,
    fraction: helium / (helium + r.delivered),
    halfHeatingQ,
    gridQ,
    maximum,
  };
}

export function renderSelfHeating(host, p, r) {
  host.hidden = p.mode !== "continuous" || !!r.error;
  if (host.hidden) return;
  const comparison = heatingComparison(p, r);
  if (!comparison) {
    host.textContent = "With no external heating, this model cannot determine the self-heating share or break-even Q.";
    return;
  }
  if (!host.firstElementChild) {
    host.innerHTML = `
      <div class="heating-summary">
        <span>Plasma heat from helium <strong class="heating-share"></strong></span>
        <strong class="heating-q"></strong>
      </div>
      <div class="heating-scale">
        <div class="heating-mark heating-half"><span>Half from helium at Q = ${halfHeatingQ}</span></div>
        <div class="heating-track" aria-hidden="true">
          <span>0</span><i></i><span class="heating-max"></span>
        </div>
        <div class="heating-mark heating-grid"><span></span></div>
      </div>`;
  }
  const { helium, fraction, gridQ, maximum } = comparison;
  const position = q => `${100 * q / maximum}%`;
  host.querySelector(".heating-share").textContent =
    `${format.format(helium)} MW · ${format.format(Math.round(fraction * 1000) / 10)}%`;
  host.querySelector(".heating-q").textContent = `Q = ${format.format(p.gain)}`;
  host.querySelector(".heating-max").textContent = maximum;
  host.style.setProperty("--current-q", position(p.gain));
  host.style.setProperty("--half-q", position(halfHeatingQ));
  const grid = host.querySelector(".heating-grid");
  grid.classList.toggle("off-scale", gridQ === null || gridQ > maximum);
  grid.style.setProperty("--mark", gridQ === null ? "50%" : position(Math.min(gridQ, maximum)));
  grid.firstElementChild.textContent = gridQ === null
    ? "No electrical break-even at zero capture or conversion"
    : `Electrical break-even at Q ≈ ${format.format(gridQ)}${gridQ > maximum ? " →" : ""}`;
}
