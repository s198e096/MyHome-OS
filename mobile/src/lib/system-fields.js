// Which details the Add/Edit system form asks for, per type of system.
//
// Most systems are a manufactured unit - a water heater, a camera - so they get
// Brand, Model number and Serial number, and a label to photograph. Others have
// no model or serial number at all (a roof, a fence, a deck), and are better
// described by what they are made of, what shape they are in and how big they
// are. This file says which applies to what; ItemFields (the form),
// ItemFormScreen (saving), SystemDetail (the page) and system-info (the
// "missing details" list) all read it, so a type is described in one place.
import { ROOF_PHOTO_LABELS, ROOF_TYPE_FIELDS } from "./constants.js";

// How a system is doing. The key is what is stored in the `condition` column.
export const CONDITION_OPTIONS = [
  { key: "good", label: "Good" },
  { key: "fair", label: "Fair" },
  { key: "poor", label: "Poor" },
  { key: "needs_replacing", label: "Needs replacing" },
];
export const conditionLabel = (key) => CONDITION_OPTIONS.find((o) => o.key === key)?.label || "";

const DEFAULT_FIELDS = {
  brand: { label: "Brand", placeholder: "e.g. Carrier" },
  model: { label: "Model number", placeholder: "e.g. 24ACC636" },
  serial: { label: "Serial number (S/N)", placeholder: "e.g. 4H67T2991" },
  location: true,
  // A dropdown of what it is made of / what kind it is: { label, options }.
  // The key picked is stored in the system's `systemType`.
  typeField: null,
  condition: false,
  // One free-text detail whose meaning depends on the type ("Length",
  // "Number of zones", ...): { label, placeholder }. Stored in `size`.
  size: null,
  // undefined: the usual label photos with AI auto-fill. A string: one plain
  // photo with that label. false: no photo section.
  photo: undefined,
};

// `optional` marks a field that is offered but never nagged about (it is not
// listed as missing on the incomplete-systems screen).
const field = (label, placeholder, optional = false) => ({ label, placeholder, optional });
const type = (label, ...options) => ({ label, options: options.map(([key, text]) => ({ key, label: text })) });

// What it is made of, per type. (Keys are what gets stored, so they stay put
// even if a label is reworded.)
const WATERPROOFING_TYPES = type("Waterproofing type",
  ["underlayment", "Underlayment (felt or synthetic)"], ["ice_water_shield", "Ice & water shield"],
  ["flashing", "Flashing"], ["sealant", "Sealant or coating"], ["other", "Other"]);
const GUTTER_MATERIALS = type("Material",
  ["aluminum", "Aluminum"], ["vinyl", "Vinyl"], ["galvanized_steel", "Galvanized steel"], ["copper", "Copper"], ["other", "Other"]);
const BALCONY_MATERIALS = type("Material",
  ["wood", "Wood"], ["concrete", "Concrete"], ["steel", "Steel"], ["composite", "Composite"], ["other", "Other"]);
const DECK_MATERIALS = type("Material",
  ["pressure_treated", "Pressure-treated wood"], ["cedar_redwood", "Cedar or redwood"], ["composite", "Composite"],
  ["pvc", "PVC / vinyl"], ["other", "Other"]);
const FENCE_MATERIALS = type("Material",
  ["wood", "Wood"], ["vinyl", "Vinyl"], ["chain_link", "Chain-link"], ["aluminum", "Aluminum"],
  ["wrought_iron", "Wrought iron or steel"], ["composite", "Composite"], ["other", "Other"]);
const DRAINAGE_TYPES = type("Drainage type",
  ["french_drain", "French drain"], ["swale", "Swale or grading"], ["catch_basin", "Catch basin"], ["dry_well", "Dry well"],
  ["downspout_extension", "Downspout extension"], ["other", "Other"]);
const POND_TYPES = type("Pond type",
  ["garden_pond", "Garden pond"], ["koi_pond", "Koi pond"], ["water_feature", "Fountain or water feature"], ["other", "Other"]);
const POOL_TYPES = type("Pool type",
  ["inground_concrete", "In-ground, concrete or gunite"], ["inground_vinyl", "In-ground, vinyl liner"],
  ["inground_fiberglass", "In-ground, fiberglass"], ["aboveground", "Above-ground"], ["other", "Other"]);
const PIPE_MATERIALS = type("Pipe material",
  ["copper", "Copper"], ["pex", "PEX"], ["cpvc", "CPVC"], ["pvc", "PVC"], ["galvanized", "Galvanized steel"],
  ["polybutylene", "Polybutylene (grey plastic)"], ["other", "Other"]);
const CHIMNEY_TYPES = type("Chimney type",
  ["masonry", "Masonry"], ["prefab_metal", "Prefabricated metal"], ["other", "Other"]);
const KIT_TYPES = type("Kit type",
  ["first_aid", "First-aid kit"], ["water_food", "Emergency water and food"], ["flashlights", "Flashlights and batteries"],
  ["go_bag", "Go-bag or evacuation kit"], ["other", "Other"]);
const DETECTOR_TYPES = type("Detects",
  ["smoke", "Smoke"], ["co", "Carbon monoxide (CO)"], ["gas", "Combustible fuel gas"], ["all", "All (smoke, CO & gas)"]);
const TOILET_TYPES = type("Toilet type",
  ["one_piece", "One-piece"], ["two_piece", "Two-piece"], ["wall_hung", "Wall-hung"], ["other", "Other"]);
const FAUCET_FINISHES = type("Finish",
  ["chrome", "Chrome"], ["brushed_nickel", "Brushed nickel"], ["matte_black", "Matte black"], ["bronze", "Bronze"],
  ["brass_gold", "Brass or gold"], ["other", "Other"]);
const TUB_MATERIALS = type("Tub and shower material",
  ["acrylic", "Acrylic"], ["fiberglass", "Fiberglass"], ["cast_iron", "Cast iron"], ["tile", "Tile"],
  ["solid_surface", "Solid surface"], ["other", "Other"]);
const WINDOW_FRAMES = type("Frame material",
  ["vinyl", "Vinyl"], ["wood", "Wood"], ["aluminum", "Aluminum"], ["fiberglass", "Fiberglass"],
  ["clad_wood", "Aluminum-clad wood"], ["other", "Other"]);
const DOOR_MATERIALS = type("Door material",
  ["wood", "Wood"], ["steel", "Steel"], ["fiberglass", "Fiberglass"], ["glass", "Glass or sliding"], ["other", "Other"]);
const GARAGE_DOOR_MATERIALS = type("Door material",
  ["steel", "Steel"], ["wood", "Wood"], ["aluminum", "Aluminum"], ["composite", "Fiberglass or composite"], ["other", "Other"]);

// Nothing manufactured to look up: no brand, model or serial number.
const NO_MAKE = { brand: null, model: null, serial: null };

// The roof subsystems (a new roof, its decking, vents, gutters) are rebuilt on
// this: none have a model or serial number or a location (it is the roof
// itself), the photo is whatever ROOF_PHOTO_LABELS says, and the dropdown is
// whatever ROOF_TYPE_FIELDS has for it.
const roofLeaf = (category, extra = {}) => ({
  ...NO_MAKE,
  location: false,
  photo: ROOF_PHOTO_LABELS[category] || false,
  typeField: ROOF_TYPE_FIELDS[category] || null,
  condition: true,
  ...extra,
});

// Only the types that differ from DEFAULT_FIELDS are listed.
const OVERRIDES = {
  // Roof
  // The shingle maker still matters (its warranty), so Brand stays, renamed.
  roof_surface: roofLeaf("roof_surface", {
    brand: field("Manufacturer (optional)", "e.g. GAF, Owens Corning", true),
    size: field("Roof size", "e.g. 2,400 sq ft"),
  }),
  roof_decking: roofLeaf("roof_decking"),
  waterproofing: roofLeaf("waterproofing", { typeField: WATERPROOFING_TYPES }),
  intake_vents: roofLeaf("intake_vents"),
  exhaust_vents: roofLeaf("exhaust_vents"),
  gutters: roofLeaf("gutters", { typeField: GUTTER_MATERIALS, size: field("Length", "e.g. 120 ft") }),

  // The rest of the house and yard that is built rather than bought
  balcony: { ...NO_MAKE, typeField: BALCONY_MATERIALS, condition: true, size: field("Size", "e.g. 80 sq ft"), photo: "Photo" },
  deck: {
    ...NO_MAKE,
    brand: field("Decking brand (optional)", "e.g. Trex", true),
    typeField: DECK_MATERIALS,
    condition: true,
    size: field("Deck size", "e.g. 300 sq ft"),
    photo: "Photo",
  },
  fence: { ...NO_MAKE, typeField: FENCE_MATERIALS, condition: true, size: field("Length", "e.g. 150 ft"), photo: "Photo" },
  outdoor_drainage: { ...NO_MAKE, typeField: DRAINAGE_TYPES, condition: true, photo: "Photo" },
  landscaping: { ...NO_MAKE, condition: true, size: field("Area", "e.g. 0.25 acre"), photo: "Photo" },
  pond: { ...NO_MAKE, typeField: POND_TYPES, condition: true, size: field("Size", "e.g. 1,000 gallons"), photo: "Photo" },
  pool: { ...NO_MAKE, typeField: POOL_TYPES, condition: true, size: field("Pool size", "e.g. 15,000 gallons"), photo: "Photo" },
  water_supply: {
    ...NO_MAKE, typeField: PIPE_MATERIALS, condition: true, size: field("Water source", "e.g. City water or well"), photo: "Photo",
  },
  // The house's own, so it has no brand, model or serial number (see
  // HOUSE_BUILT_CATEGORIES); its photo is handled there too.
  chimney: { ...NO_MAKE, typeField: CHIMNEY_TYPES, condition: true },
  emergency_supplies: { ...NO_MAKE, typeField: KIT_TYPES, size: field("Next expiry date", "e.g. March 2027"), photo: "Photo" },

  // Appliances share one category, so what the appliance IS (Oven, Microwave)
  // goes in the first field instead of the maker.
  appliance: { brand: field("Appliance name", "e.g. Oven, Microwave"), model: field("Model number", "e.g. LDFN454HT") },

  // Brand and model, but nothing with a serial number
  toilet: { serial: null, typeField: TOILET_TYPES },
  sink_faucet: { serial: null, typeField: FAUCET_FINISHES },
  shower_bathtub: { serial: null, typeField: TUB_MATERIALS },
  windows: {
    serial: null, typeField: WINDOW_FRAMES, size: field("Number of windows and panes", "e.g. 12, double-pane"),
    // Windows don't usually have an accessible manufacturer label to photograph.
    photo: false,
  },
  // Doors don't usually have an accessible manufacturer label to photograph either.
  doors: { serial: null, typeField: DOOR_MATERIALS, photo: false },
  exterior: { serial: null, model: field("Color name or code", "e.g. SW 7005 Pure White") },
  irrigation_system: { serial: null, size: field("Number of zones", "e.g. 6") },
  fire_pit: { serial: null },
  garage_door: { serial: null, typeField: GARAGE_DOOR_MATERIALS },
  electrical_panel: { serial: null, size: field("Amperage", "e.g. 200A") },
  motion_detector: { serial: null },
  smart_lock: { serial: null },
  security_lighting: { serial: null },
  smoke_detector: { serial: null, typeField: DETECTOR_TYPES },
  fire_extinguisher: { serial: null, size: field("Type & size", "e.g. ABC, 5 lb") },
  radon_mitigation: { serial: null, brand: field("Fan brand", "e.g. RadonAway"), model: field("Fan model", "e.g. RP145") },
};

// A powered attic fan is a unit with a make and model like any other, unlike
// the plain vents it is listed with.
const POWERED_FAN = { brand: DEFAULT_FIELDS.brand, model: DEFAULT_FIELDS.model, serial: DEFAULT_FIELDS.serial };

// The details to ask for on a system of this type. `systemType` is only needed
// for the one type where the choice changes the answer (see POWERED_FAN).
export function systemFields(category, systemType) {
  const fields = { ...DEFAULT_FIELDS, ...OVERRIDES[category] };
  if (category === "exhaust_vents" && systemType === "powered_attic_fan") return { ...fields, ...POWERED_FAN };
  return fields;
}
