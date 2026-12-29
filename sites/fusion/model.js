/** Educational energy accounting, all powers in MW, pulse energy in MJ. */
export function balance(p) {
  const keys = [
    "gain",
    "heating",
    "energy",
    "rate",
    "driver",
    "capture",
    "thermal",
    "aux",
  ];
  if (
    !["continuous", "pulsed", "inertia"].includes(p.mode) ||
    keys.some((k) => !Number.isFinite(p[k]) || p[k] < 0) ||
    p.driver <= 0 ||
    p.driver > 1 ||
    p.capture > 1 ||
    p.thermal > 1
  )
    return {
      error:
        "Driver efficiency must be above zero; efficiencies must be between 0 and 100%.",
    };
  const delivered = p.mode === "continuous" ? p.heating : p.energy * p.rate;
  const fusion = delivered * p.gain,
    gross = p.thermal * p.capture * fusion,
    driver = delivered / p.driver,
    aux = p.mode === "inertia" ? p.aux * p.rate : p.aux,
    consumption = driver + aux;
  const denominator = p.thermal * p.capture * delivered;
  const difference = gross - consumption;
  const roundoff = 4 * Number.EPSILON * Math.max(gross, consumption);
  return {
    delivered,
    fusion,
    gross,
    driver,
    aux,
    consumption,
    net: Math.abs(difference) <= roundoff ? 0 : difference,
    threshold: denominator > 0 ? consumption / denominator : null,
    ratio: consumption > 0 ? gross / consumption : null,
  };
}
// The slider steps produce up to seven decimal places. Division by driver
// efficiency can repeat, so mark both that quotient and the resulting net.
const power = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 10 });
export function balanceEquations(p, r) {
  const show = power.format;
  const roundedDriver = Number(r.driver.toPrecision(10));
  const driverSign = Math.abs(roundedDriver - r.driver) > 4 * Number.EPSILON * r.driver ? "≈" : "=";
  const fusion = p.mode === "continuous"
    ? `${p.gain} × ${p.heating}`
    : `${p.energy} × ${p.gain} × ${p.rate}`;
  const lines = [
    `Fusion = ${fusion} = ${show(r.fusion)} MW`,
    `Gross = ${p.thermal} × ${p.capture} × ${show(r.fusion)} = ${show(r.gross)} MW`,
    `Driver = ${show(r.delivered)} / ${p.driver} ${driverSign} ${show(r.driver)} MW`,
  ];
  if (p.mode === "inertia") lines.push(`Other = ${p.aux} MJ × ${p.rate} Hz = ${show(r.aux)} MW`);
  lines.push(`Net = ${show(r.gross)} − ${show(r.driver)} − ${show(r.aux)} ${driverSign} ${show(r.net)} MW`);
  return lines;
}

export const defaults = {
  continuous: {
    mode: "continuous",
    gain: 10,
    heating: 50,
    energy: 10,
    rate: 10,
    driver: 0.5,
    capture: 1,
    thermal: 0.4,
    aux: 50,
  },
  pulsed: {
    mode: "pulsed",
    gain: 30,
    heating: 50,
    energy: 10,
    rate: 10,
    driver: 0.2,
    capture: 1,
    thermal: 0.4,
    aux: 100,
  },
  inertia: {
    mode: "inertia",
    gain: 25,
    heating: 50,
    energy: 10,
    rate: 10,
    driver: 0.12,
    capture: 1,
    thermal: 0.45,
    aux: 5,
  },
};
export function targetCost(rate, cost, net) {
  return net > 0 ? (3600 * rate * cost) / net : null;
}
export function readScenario(params) {
  const mode = ["continuous", "pulsed", "inertia"].includes(params.get("mode"))
    ? params.get("mode")
    : "continuous";
  const p = { ...defaults[mode] };
  const limits = {
    gain: [0, 100, 0.1],
    heating: [0, 200, 1],
    energy: [0, 20, 0.1],
    rate: [0, 20, 0.1],
    driver: [0.01, 1, 0.01],
    capture: [0, 1, 0.01],
    thermal: [0, 0.6, 0.01],
    aux: [0, mode === "inertia" ? 50 : 500, mode === "inertia" ? 0.1 : 1],
  };
  for (const [k, [min, max, step]] of Object.entries(limits))
    if (params.has(k) && params.get(k).trim() !== "") {
      const v = Number(params.get(k));
      if (Number.isFinite(v))
        p[k] = Number(
          (Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(
            2,
          ),
        );
    }
  return p;
}
