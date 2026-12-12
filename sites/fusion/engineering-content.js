// Reader-facing explanations; the detailed evidence requirements remain in
// the canonical snapshot and are available beneath each panel.
export const engineeringPanels = {
  plasma_and_fuel_physics: {
    title: "Keep enough energy in the fuel",
    lead: "A plasma can reach extreme temperatures and still lose heat too fast for useful fusion.",
    paragraphs: [
      "At a given temperature, denser fuel can make up for a shorter energy confinement time. A temperature record alone tells us little about how much fusion energy a machine can produce.",
      "Experiments with ordinary hydrogen or deuterium can show how well a machine controls plasma. Switching to a D–T mixture changes the reaction rate and adds heating from helium nuclei. Proton–boron fuel needs much higher temperatures and loses more energy to radiation.",
    ],
    note: "Pulse length can far exceed energy confinement time. A plasma can last for minutes even if it loses its heat in seconds, as long as heating keeps replacing that energy.",
    layout: "aside",
    sourceIds: ["PHY_002", "PHY_006", "PHY_007", "PHY_023"],
  },
  electrical_balance: {
    title: "The heating system can consume the surplus",
    lead: "Two plants can generate the same amount of electricity while only one supplies the grid.",
    paragraphs: [
      "In both examples the plasma receives 50 MW of heat. Halving the heating efficiency from 50% to 25% doubles the electricity the heaters draw. That extra 100 MW turns a 50 MW surplus into a 50 MW deficit.",
    ],
    layout: "wide",
    sourceIds: ["PHY_006"],
  },
  sustained_operation: {
    title: "What happens between laser shots?",
    lead: "Every shot destroys its target. A laser power plant would need to hit fresh targets several times a second.",
    paragraphs: [
      "While the laser recharges, debris must clear from the chamber. The plant has to inject a new cryogenic target, track it in flight and fire at the right instant to reproduce the fusion yield.",
      "Steady-state designs must supply fuel and remove exhaust continuously. Concentrated heat can erode the divertor, letting impurities into the plasma and cooling it.",
    ],
    layout: "aside",
    sourceIds: ["PHY_023", "PHY_034", "PHY_042"],
  },
  fuel_cycle: {
    title: "A working reactor can still run short of fuel",
    lead: "A D–T plant must breed replacement tritium from lithium and recycle it fast enough to keep running.",
    paragraphs: [
      "The plant recovers fuel from two places. Neutrons reacting with lithium in the blanket produce new tritium. A separate system strips helium and impurities from the exhaust to recover unburned deuterium and tritium.",
      "Fuel stuck in processing pipes cannot power the next pulse. Over time, breeding must outpace consumption, processing losses, and tritium’s 12.3-year radioactive decay.",
    ],
    note: "Other fuels avoid tritium breeding but face much steeper temperature, confinement, or supply constraints.",
    layout: "aside",
    sourceIds: ["PHY_002", "PHY_022"],
  },
  materials_and_maintenance: {
    title: "Plan for damage, wear, and replacement",
    lead: "Magnetic fields confine charged plasma, but D–T neutrons fly straight into the surrounding walls.",
    paragraphs: [
      "Neutrons deliver useful heat while knocking atoms out of place, causing structural alloys to swell or turn brittle under years of thermal and mechanical stress.",
      "Radiation can make components unsafe to handle directly. Designers must leave enough space for remote tools to reach, unbolt, replace and reseal heavy parts inside the machine.",
    ],
    note: "During a blanket replacement, the plant still incurs costs while it sells no electricity.",
    layout: "aside",
    sourceIds: ["PHY_023", "PHY_024", "PHY_042", "PHY_043"],
  },
  delivery_and_economics: {
    title: "Electricity has to pay for the whole plant",
    lead: "A commercial plant pays for the core, turbines, cooling, fuel cycle, remote maintenance, and financing.",
    paragraphs: [
      "Fixed capital and financing costs keep ticking during outages. Even a net-electric reactor can be uneconomical if blankets wear out too quickly or target consumables cost too much.",
      "Before selling a single megawatt-hour, developers must integrate the equipment, qualify suppliers, secure grid and cooling permits and finance years of construction.",
    ],
    note: "The longer the plant stays online, the more megawatt-hours it can sell to cover those fixed costs.",
    layout: "aside",
    sourceIds: ["PHY_006", "PHY_042"],
  },
};
