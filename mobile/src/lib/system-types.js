import { CATEGORY_META } from "./constants.js";

// Shared by onboarding (guided walkthroughs) and the Add system form, so both
// offer the same system types and the same "not sure?" questions.


// Default names for the units a guided HVAC walkthrough creates: the same
// labels the unguided path falls back to, so both routes read the same. The
// user can rename either whenever they like.
export const HVAC_INDOOR_NAME = CATEGORY_META.hvac_indoor.label;
export const HVAC_OUTDOOR_NAME = CATEGORY_META.hvac_outdoor.label;

// Placeholder names earlier versions wrote for HVAC units. Systems saved back
// then still carry them, so they must keep counting as placeholders (see
// GENERIC_UNIT_LABELS below).
const LEGACY_HVAC_LABELS = [
  "Gas furnace",
  "Central AC condenser",
  "Heat pump air handler",
  "Heat pump outdoor unit",
  "Mini split indoor head",
  "Mini split outdoor compressor",
  "Packaged HVAC unit",
  "Through-wall AC unit",
];

// The five HVAC configurations we can recognize. Each maps to one or two
// actual system entries (most configurations split into an indoor and an
// outdoor unit) — the real brand/model are left for the user to fill in
// later via the regular details walkthrough, but `brand` holds the default
// name ("HVAC - Indoor Unit" / "HVAC - Outdoor Unit"). Deliberately not
// `model`: systemHasDetails() requires both brand and model before marking a
// system "Completed", so leaving model unset here (as every quick-add path
// does) keeps picking a type alone from looking like a finished walkthrough.
export const HVAC_TYPES = {
  furnace_ac: {
    label: "Gas Furnace + Central AC",
    hint: "Most common",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  heat_pump: {
    label: "Central heat pump system",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  mini_split: {
    label: "Ductless mini split",
    units: [
      { category: "hvac_indoor", brand: HVAC_INDOOR_NAME },
      { category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME },
    ],
  },
  packaged: {
    label: "Packaged HVAC system",
    units: [{ category: "hvac_outdoor", brand: HVAC_OUTDOOR_NAME }],
  },
  through_wall: {
    label: "Through-wall AC",
    units: [{ category: "hvac_indoor", brand: HVAC_INDOOR_NAME }],
  },
};

// A short decision tree for "Guide me" — each node is a yes/no question;
// "yes"/"no" point to either another node key, or directly to an HVAC_TYPES
// key once the answers resolve to a specific configuration.
export const HVAC_GUIDE_TREE = {
  start: {
    text: "Do you have ductwork — vents in the ceiling or floor throughout the house?",
    yes: "packaged_check",
    no: "wall_unit",
  },
  packaged_check: {
    text: "Is there a single box outside (often on the roof or a concrete pad) that handles both heating and cooling by itself, with no separate furnace indoors?",
    yes: "packaged",
    no: "heat_source",
  },
  heat_source: {
    text: "Does the heat come from a gas furnace indoors (a flame or pilot light), rather than a heat pump outside?",
    yes: "furnace_ac",
    no: "heat_pump",
  },
  wall_unit: {
    text: "Is it a single unit built into one wall, cooling just that room — not a separate box outside connected by a thin pipe?",
    yes: "through_wall",
    no: "mini_split",
  },
};

// The five water heater types we can recognize. Unlike HVAC these are
// always a single unit — the real brand/model are left for later, but
// `brand` gets a descriptive placeholder (see the note on HVAC_TYPES above
// for why it's `brand` and not `model`).
export const WATER_HEATER_TYPES = {
  tank: {
    label: "Conventional Tank Water Heater",
    hint: "Most common",
    units: [{ category: "water_heater", brand: "Conventional tank water heater" }],
  },
  tankless: {
    label: "Tankless (On-Demand) Water Heater",
    units: [{ category: "water_heater", brand: "Tankless water heater" }],
  },
  heat_pump_wh: {
    label: "Heat Pump (Hybrid) Water Heater",
    units: [{ category: "water_heater", brand: "Heat pump (hybrid) water heater" }],
  },
  solar: {
    label: "Solar Water Heater",
    units: [{ category: "water_heater", brand: "Solar water heater" }],
  },
  point_of_use: {
    label: "Point-of-Use Water Heater",
    units: [{ category: "water_heater", brand: "Point-of-use water heater" }],
  },
};

// Decision tree for the water heater "Guide me" flow — same shape as
// HVAC_GUIDE_TREE above.
export const WATER_HEATER_GUIDE_TREE = {
  start: {
    text: "Is there a tank that stores a large amount of hot water (usually 40–80 gallons)?",
    yes: "tank_fan_check",
    no: "single_fixture_check",
  },
  tank_fan_check: {
    text: "Does it have a fan on top, or make a humming/compressor sound like a mini air conditioner?",
    yes: "heat_pump_wh",
    no: "solar_check",
  },
  solar_check: {
    text: "Are there solar panels or a collector on the roof connected to it?",
    yes: "solar",
    no: "tank",
  },
  single_fixture_check: {
    text: "Is it a small unit installed right at (or under) a single sink or fixture, just for that one tap?",
    yes: "point_of_use",
    no: "tankless",
  },
};

// The four backup generator types we can recognize. Always a single unit.
export const GENERATOR_TYPES = {
  standby: {
    label: "Standby Generator",
    hint: "Most common",
    units: [{ category: "generator", brand: "Standby generator" }],
  },
  portable: {
    label: "Portable Generator",
    units: [{ category: "generator", brand: "Portable generator" }],
  },
  inverter: {
    label: "Inverter Generator",
    units: [{ category: "generator", brand: "Inverter generator" }],
  },
  diesel: {
    label: "Diesel Generator",
    units: [{ category: "generator", brand: "Diesel generator" }],
  },
};

// Decision tree for the generator "Guide me" flow — same shape as the
// others above.
export const GENERATOR_GUIDE_TREE = {
  start: {
    text: "Is it permanently installed outside and turns on automatically during a power outage, without you starting it?",
    yes: "fuel_check",
    no: "size_check",
  },
  fuel_check: {
    text: "Does it run on diesel fuel, rather than natural gas or propane?",
    yes: "diesel",
    no: "standby",
  },
  size_check: {
    text: "Is it a small, quiet unit you'd carry by a handle — rather than a larger wheeled unit you roll into place?",
    yes: "inverter",
    no: "portable",
  },
};

// The three solar panel installations we can recognize. Always a single
// unit.
export const SOLAR_TYPES = {
  roof_mounted: {
    label: "Roof-Mounted Solar Panels",
    hint: "Most common",
    units: [{ category: "solar", brand: "Roof-mounted solar panels" }],
  },
  ground_mounted: {
    label: "Ground-Mounted Solar Panels",
    units: [{ category: "solar", brand: "Ground-mounted solar panels" }],
  },
  roof_tiles: {
    label: "Solar Roof Tiles / Shingles",
    units: [{ category: "solar", brand: "Solar roof tiles / shingles" }],
  },
};

// Decision tree for the solar panel "Guide me" flow — same shape as the
// others above.
export const SOLAR_GUIDE_TREE = {
  start: {
    text: "Are the panels mounted on the ground or a pole away from the house, rather than on the roof?",
    yes: "ground_mounted",
    no: "tile_check",
  },
  tile_check: {
    text: "Do the panels look like a normal roof surface itself (flat, shingle-like), rather than separate panels racked on top of the roof?",
    yes: "roof_tiles",
    no: "roof_mounted",
  },
};

// The three EV charger configurations we can recognize — Level 1, and
// Level 2 split into hardwired vs. plug-in. Always a single unit.
export const EV_CHARGER_TYPES = {
  level1: {
    label: "Level 1 Charger",
    hint: "Plugs into a standard outlet",
    units: [{ category: "ev_charger", brand: "Level 1 EV charger" }],
  },
  level2_hardwired: {
    label: "Level 2 Charger — Hardwired",
    hint: "Wired directly, no plug",
    units: [{ category: "ev_charger", brand: "Level 2 EV charger (hardwired)" }],
  },
  level2_plugin: {
    label: "Level 2 Charger — Plug-in",
    hint: "Plugs into a dedicated outlet",
    units: [{ category: "ev_charger", brand: "Level 2 EV charger (plug-in)" }],
  },
};

// Decision tree for the EV charger "Guide me" flow — first distinguishes
// Level 1 from Level 2, then (within Level 2) hardwired from plug-in.
export const EV_CHARGER_GUIDE_TREE = {
  start: {
    text: "Does it plug into a regular wall outlet (the kind you'd plug a toaster into), charging slowly overnight?",
    yes: "level1",
    no: "hardwire_check",
  },
  hardwire_check: {
    text: "Is it wired directly into your electrical panel, with no plug or outlet at all?",
    yes: "level2_hardwired",
    no: "level2_plugin",
  },
};

// Every placeholder label a guided walkthrough can write into `brand` (see
// HVAC_TYPES above for why it's `brand` and not `model`). SystemDetailsStep
// uses this to tell a real, user/scan-provided brand apart from one of these
// placeholders, so it knows whether a label photo still needs auto-scanning.
export const GENERIC_UNIT_LABELS = new Set([
  ...LEGACY_HVAC_LABELS,
  ...[HVAC_TYPES, WATER_HEATER_TYPES, GENERATOR_TYPES, SOLAR_TYPES, EV_CHARGER_TYPES].flatMap((types) =>
    Object.values(types).flatMap((t) => t.units.map((u) => u.brand))
  ),
]);

// Which type list + guide questions apply to each system category in the Add
// system form. Both HVAC categories share one list.
const FORM_TYPE_SETS = {
  hvac_indoor: { types: HVAC_TYPES, tree: HVAC_GUIDE_TREE, noun: "HVAC system" },
  hvac_outdoor: { types: HVAC_TYPES, tree: HVAC_GUIDE_TREE, noun: "HVAC system" },
  water_heater: { types: WATER_HEATER_TYPES, tree: WATER_HEATER_GUIDE_TREE, noun: "water heater" },
  generator: { types: GENERATOR_TYPES, tree: GENERATOR_GUIDE_TREE, noun: "generator" },
  solar: { types: SOLAR_TYPES, tree: SOLAR_GUIDE_TREE, noun: "solar installation" },
  ev_charger: { types: EV_CHARGER_TYPES, tree: EV_CHARGER_GUIDE_TREE, noun: "EV charger" },
};

// The picker options for a category, or null when it has no types. `brand` is
// what picking the type writes into the system's Brand field (the same
// placeholder onboarding uses; HVAC types cover an indoor and an outdoor unit,
// so theirs says which unit this is).
export function systemTypeSet(category) {
  const set = FORM_TYPE_SETS[category];
  if (!set) return null;
  const options = Object.entries(set.types).map(([key, t]) => ({
    key,
    label: t.label,
    hint: t.hint,
    brand: set.types === HVAC_TYPES ? `${t.label} - ${CATEGORY_META[category].label}` : t.units[0].brand,
  }));
  return { options, tree: set.tree, noun: set.noun };
}
