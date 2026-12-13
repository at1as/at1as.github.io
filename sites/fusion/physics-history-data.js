// Selected results from S. E. Wurzel and S. C. Hsu, Phys. Plasmas 32, 112106
// (2025), Tables 1–3, https://arxiv.org/html/2505.03834v6 (Atlas PHY_007).
// These are examples across years and concepts, not every shot or a record list.
// The last three numerical columns are tabulated independently. Do not multiply
// rounded values to reconstruct either product or infer an experiment's gain.
//
// Rows: facility, date as published, shot or operating condition, ion temperature
// (keV), Lawson parameter (m⁻³ s), triple product (keV m⁻³ s), table footnotes.
// Tables 1 and 2 use central values and energy confinement time τE*.
// The laser subset of Table 3 uses neutron-weighted temperature and stagnation time.

// Match the experiment or its operator. Earlier devices such as JT-60U and W7-A
// do not belong to the profiles for JT-60SA or W7-X.
const profiles = {
  JET: "joint-european-torus",
  EAST: "east",
  KSTAR: "kstar",
  PI3: "general-fusion",
  ST40: "tokamak-energy",
  "W7-X": "wendelstein-7-x",
  FuZE: "zap-energy",
  "C-2U": "tae-technologies",
  "C-2W": "tae-technologies",
  OMEGA: "omega",
  NIF: "national-ignition-facility",
  SPARC: "commonwealth-fusion-systems",
  ITER: "iter",
};

const footnotes = {
  "*": "The authors estimated peak conditions from volume averages.",
  "†": "The authors estimated ion temperature from electron temperature.",
  "‡": "The authors inferred ion density from electron density.",
  "#": "The authors converted the reported confinement time to a common energy-loss convention.",
};

const context = {
  "jet-2023-10-09": "The 69 MJ energy record came from a different pulse on 3 October.",
  "w7-x-2017-12-07": "The later 43-second result measures how long a high triple product lasted.",
  "fuze-2022": "The authors assumed a confinement time of 1 microsecond based on plasma flow.",
  "c-2w-2023": "The authors estimated the confinement time from a published graph.",
  "nif-2021-02-20": "The burn rate stayed above half its peak for 135 picoseconds. The hot spot fell short of ignition.",
  "nif-2021-08-08": "The hot spot ignited. The burn rate stayed above half its peak for 89 picoseconds. Fusion released less energy than the lasers delivered to the target.",
};

function series(table, approach, rows, projected = false) {
  return rows.map(([facility, date, shot, temperature, lawson, triple, flags = ""]) => {
    const id = facility.toLowerCase().replaceAll(" ", "-") + "-" + date;
    const notes = [context[id], ...Array.from(flags, flag => footnotes[flag])];
    return {
      id, facility, approach, family: table === 3 ? "inertial" : "magnetic",
      date, year: Number(date.slice(0, 4)), shot, temperature, lawson, triple,
      table, projected, sourceIds: ["PHY_007"], entityId: profiles[facility] ?? null,
      note: notes.filter(Boolean).join(" "),
    };
  });
}

export const physicsHistory = [
  ...series(1, "Tokamak", [
    ["T-3", "1969", "25 kOe, 85 kA", 0.3, 6.8e16, 2.0e16, "‡"],
    ["ST", "1971", "10 cm limiter, 42 kA", 0.5, 1.4e17, 6.8e16, "‡"],
    ["ST", "1972", "12 cm limiter", 0.4, 6.0e17, 2.4e17, "‡"],
    ["TFR", "1974", "Molybdenum limiter", 0.95, 1.3e18, 1.3e18, "‡"],
    ["PLT", "1976", "22149-231", 1.54, 2.1e18, 3.2e18, "‡"],
    ["Alcator A", "1978", "8.7 T discharge", 0.8, 3.0e19, 2.4e19, "‡"],
    ["Alcator C", "1984", "Multiple pellet injection", 1.5, 7.8e19, 1.2e20, "‡"],
    ["ASDEX", "1988", "23349-57", 0.8, 9.0e18, 7.2e18, "‡*"],
    ["JET", "1991-11-02", "26087", 18.6, 3.3e19, 6.1e20, "#"],
    ["JET", "1991-11-09", "26148", 18.8, 1.4e19, 2.7e20, "#"],
    ["TFTR", "1992-10-29", "68522", 29.0, 1.2e19, 3.5e20, "#"],
    ["TFTR", "1994-05-27", "76778", 44, 1.2e19, 5.3e20, "#"],
    ["TFTR", "1995-02-17", "83546", 43, 1.8e19, 7.9e20, "#"],
    ["JT-60U", "1996", "E26939", 45.0, 1.1e19, 5.1e20, "#"],
    ["DIII-D", "1997", "87977", 18.1, 2.0e19, 3.7e20, "#"],
    ["JET", "1997-10-31", "42976", 28, 1.7e19, 4.7e20, "#"],
    ["JT-60U", "1998", "E31872", 16.8, 3.3e19, 5.6e20, "#"],
    ["EAST", "2012", "41195", 0.9, 1.2e18, 1.1e18, "‡"],
    ["KSTAR", "2014", "7081", 2, 4.8e18, 9.6e18, "‡*"],
    ["EAST", "2015", "56933", 2.1, 4.6e18, 9.6e18, "‡"],
    ["C-Mod", "2016", "1160930033", 2.5, 3.0e19, 7.4e19, "†‡"],
    ["ASDEX-U", "2016", "32305", 8, 2.8e18, 2.2e19, "‡"],
    ["JET", "2021-12-21", "99972", 11, 2.0e19, 2.2e20, "‡"],
    ["JET", "2023-10-09", "104600", 7, 2.1e19, 1.4e20, "†‡"],
  ]),
  ...series(1, "Spherical tokamak", [
    ["START", "1998", "35533", 0.2, 3.1e17, 6.1e16, "†‡*"],
    ["MAST", "2006", "14626", 3, 1.5e18, 4.5e18, "‡"],
    ["NSTX", "2009", "129041", 1.2, 4.0e18, 4.8e18, "‡"],
    ["PI3", "2021", "21 100", 0.4, 4.8e17, 1.9e17, "‡"],
    ["ST40", "2022", "10009", 9.6, 6.6e17, 6.3e18],
  ]),
  ...series(2, "Stellarator", [
    ["Model C", "1969", "ICRH heated", 0.2, 5.0e14, 1.0e14, "†‡"],
    ["W7-A", "1980", "Zero current", 0.545, 1.6e18, 8.6e17, "‡"],
    ["W7-AS", "2002", "H-NBI mode", 2.28, 6.6e18, 1.5e19, "*‡"],
    ["HSX", "2005", "QHS configuration", 0.45, 1.5e15, 6.8e14, "†‡"],
    ["LHD", "2008", "High triple product", 0.47, 1.1e20, 5.2e19, "‡"],
    ["W7-X", "2017-12-07", "W7X 20171207.006", 3.5, 1.8e19, 6.2e19, "‡"],
  ]),
  ...series(2, "Pinch", [
    ["ZETA", "1957", "140–180 kA discharges", 0.09, 1.0e16, 9.0e14, "‡"],
    ["ZaP", "2003", "Unknown", 0.1, 3.3e16, 3.3e15, "‡"],
    ["FuZE", "2018", "Series of shots", 1.8, 1.2e17, 2.2e17, "‡"],
    ["FuZE", "2022", "Repeated shots at 200 psi", 2.4, 4.9e17, 1.2e18, "†‡"],
  ]),
  ...series(2, "Mirror", [
    ["TMX-U", "1984-02-02", "2/2/84 S21", 0.15, 2.0e15, 3.0e14],
    ["GOL-3", "2007", "Unknown", 2, 6.3e17, 1.3e18],
    ["GDT", "2018", "Series of shots", 0.45, 6.6e15, 3.0e15, "†‡"],
  ]),
  ...series(2, "Field-reversed configuration", [
    ["LSX", "1993", "s 2", 0.547, 1.3e17, 7.1e16, "*"],
    ["FRX-L", "2003", "2027", 0.09, 1.3e17, 1.2e16],
    ["C-2U", "2017", "46366", 0.68, 5.9e15, 4.0e15, "*‡"],
    ["C-2W", "2019", "104989", 1.0, 3.9e16, 3.9e16, "*‡"],
    ["C-2W", "2021", "118340", 3.5, 6.5e16, 2.3e17, "*‡"],
    ["C-2W", "2023", "122588", 1, 3.4e16, 3.4e16, "†‡*"],
  ]),
  ...series(3, "Laser direct drive", [
    ["OMEGA", "2007-04-17", "47206", 2.0, 1.9e20, 3.9e20],
    ["OMEGA", "2009-09-09", "55468", 1.8, 2.7e20, 4.9e20],
    ["OMEGA", "2013-04-03", "69236", 2.8, 2.3e20, 6.5e20],
    ["OMEGA", "2015-04-28", "77068", 3.6, 3.2e20, 1.2e21],
    ["OMEGA", "2021-10-14", "102154", 4.6, 3.1e20, 1.4e21],
    ["OMEGA", "2021-11-02", "102360", 6.0, 1.1e20, 6.5e20],
    ["OMEGA", "2022-07-14", "104949", 4.6, 3.7e20, 1.7e21],
  ]),
  ...series(3, "Laser indirect drive", [
    ["NOVA", "1994", "100 atm fill", 0.9, 2.8e20, 2.5e20],
    ["NIF", "2014-03-04", "N140304", 5.5, 2.1e21, 1.1e22],
    ["NIF", "2017-08-27", "N170827", 4.5, 3.8e21, 1.7e22],
    ["NIF", "2019-09-18", "N190918", 4.43, 1.5e21, 6.7e21],
    ["NIF", "2020-11-22", "N201122", 4.65, 2.7e21, 1.3e22],
    ["NIF", "2021-02-07", "N210207", 5.66, 2.3e21, 1.3e22],
    ["NIF", "2021-02-20", "N210220", 5.13, 3.0e21, 1.6e22],
    ["NIF", "2021-08-08", "N210808", 10.9, 1.4e21, 1.6e22],
  ]),
].sort((a, b) => a.date.localeCompare(b.date));

// Keep the published Table 1 scenarios separate from experimental points.
// Years are assumptions in the 2025 paper, not current schedules or dates
// by which either device is expected to reach its peak performance.
export const physicsProjections = series(1, "Tokamak", [
  ["SPARC", "2027", "Projected", 20, 3.1e20, 6.2e21, "‡"],
  ["ITER", "2039", "Projected", 20, 3.7e20, 7.4e21, "‡"],
], true);

export function historyCsv(sourceUrl) {
  const columns = ["facility", "date", "status", "approach", "shot_or_conditions",
    "ion_temperature_keV", "lawson_s_per_m3", "triple_product_keV_s_per_m3",
    "notes", "table", "source"];
  const rows = [...physicsHistory, ...physicsProjections].map(p => [
    p.facility, p.date, p.projected ? "projection" : "experiment", p.approach,
    p.shot, p.temperature, p.lawson, p.triple, p.note, p.table, sourceUrl,
  ]);
  const cell = value => typeof value === "string" ? `"${value.replaceAll('"', '""')}"` : value;
  return [columns, ...rows].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
