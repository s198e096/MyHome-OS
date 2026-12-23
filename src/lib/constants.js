import {
  Home, Wind, Droplet, Droplets, Zap, Wrench, AppWindow, PaintBucket, DoorOpen, Warehouse, Grid2x2, Trees, Toilet, Faucet, PlugZap, Sun, EvCharger,
  Refrigerator, WashingMachine, Microwave, Flame, Snowflake, Trash2, Fan, UtensilsCrossed, CloudRain, Bath, WavesArrowDown, WavesArrowUp, BatteryCharging,
  Tv, CookingPot, AirVent, Heater, Wine, RobotVacuum, DoorClosed, Cog,
  Fence, Shrub, WavesHorizontal, WavesLadder, FlameKindling,
  Shield, Camera, Video, Radar, Siren, LockKeyhole, Spotlight,
  AlarmSmoke, Gauge, FireExtinguisher, BellRing, TriangleAlert, Radiation, BriefcaseMedical,
  Layers, Umbrella,
} from "lucide-react";

export const PRIMARY = "#16240F";
export const HERO_BG_TOP = "#D3ECBC";
export const HERO_BG_BOTTOM = "#BEE1A5";
export const ACCENT_YELLOW = "#F3EA6B";

export const TAB_ORDER = ["home", "furniture", "systems", "tasks", "costs", "docs", "account"];

export const FREE_SYSTEM_LIMIT = 10;
// Free-plan AI allowances. The real limits are enforced in the database (see
// supabase/migrations/0031_plan_gating.sql) — these only drive the wording and
// the "N left" counters, so keep them in sync with it.
export const FREE_AI_CHAT_LIMIT = 10; // questions per rolling 24 hours
export const FREE_AI_FILL_LIMIT = 10; // AI auto-fills in total (label + receipt/warranty scans)

export const ROOMS = ["Living Room", "Dining Room", "Kitchen", "Bedroom", "Bathroom", "Office", "Garage", "Other"];

// Household bills, previously offered as expense categories. No longer
// shown when adding a new expense, but kept so an expense already logged
// under one of these (and the reports feature, which separates bills from
// system costs) still work.
const BILL_CATEGORIES = ["Electricity bill", "Water bill", "Gas bill", "Other bills"];
export const isBillCategory = (category) => BILL_CATEGORIES.includes(category);

export const EXPENSE_CATEGORIES = ["Maintenance", "Repair", "Replacement", "Inspection", "Upgrade", "Other"];

export const CATEGORY_META = {
  hvac: { label: "HVAC", icon: Wind },
  hvac_indoor: { label: "HVAC - Indoor Unit", icon: Wind },
  hvac_outdoor: { label: "HVAC - Outdoor Unit", icon: Wind },
  water_heater: { label: "Water Heater", icon: Droplet },
  // "structure" is purely the tile that opens the subsystem picker below
  // (see STRUCTURE_CATEGORIES) - unlike "plumbing"/"electrical", no system
  // is ever actually saved under it, same as "hvac".
  structure: { label: "Structure", icon: Home },
  // "roof" is now just the tile that opens the subsystem picker below (see
  // ROOF_CATEGORIES) - kept as a real category too, since older systems
  // saved under it (before the split) still need a label and icon.
  roof: { label: "Roof", icon: Home },
  roof_surface: { label: "Roof Surface", icon: Layers },
  roof_decking: { label: "Roof Decking", icon: Grid2x2 },
  waterproofing: { label: "Waterproofing", icon: Umbrella },
  // "roof_ventilation" is purely the tile that opens the intake/exhaust
  // subsystem picker below (see ROOF_VENTILATION_CATEGORIES) - same idea
  // as "roof" itself, no system is ever actually saved under it.
  roof_ventilation: { label: "Roof Ventilation", icon: Fan },
  intake_vents: { label: "Intake Vents", icon: Wind },
  exhaust_vents: { label: "Exhaust Vents", icon: AirVent },
  // "plumbing" is now just the tile that opens the subsystem picker below
  // (see PLUMBING_CATEGORIES) - kept as a real category too, since older
  // systems saved under it (before the split) still need a label and icon.
  plumbing: { label: "Plumbing", icon: Droplet },
  water_supply: { label: "Water Supply System", icon: Droplets },
  toilet: { label: "Toilet", icon: Toilet },
  // "faucet" and "sink" are kept only so systems added before they were
  // merged into one still display correctly - no longer offered when
  // adding a new system.
  faucet: { label: "Faucet", icon: Faucet },
  sink: { label: "Sink", icon: Droplet },
  sink_faucet: { label: "Sink and Faucet System", icon: Faucet },
  shower_bathtub: { label: "Shower and Bathtub System", icon: Bath },
  sump_pump: { label: "Sump Pump System", icon: WavesArrowDown },
  sewage_ejector: { label: "Sewage Ejector System", icon: WavesArrowUp },
  // "electrical" is now just the tile that opens the subsystem picker below
  // (see ELECTRICAL_CATEGORIES) - kept as a real category too, since older
  // systems saved under it (before the split) still need a label and icon.
  electrical: { label: "Electrical", icon: Zap },
  electrical_panel: { label: "Electrical Panel", icon: Zap },
  generator: { label: "Backup Generator", icon: PlugZap },
  solar: { label: "Solar Panels", icon: Sun },
  ev_charger: { label: "EV Charger", icon: EvCharger },
  battery_storage: { label: "Battery Energy Storage System", icon: BatteryCharging },
  appliance: { label: "Appliance", icon: Wrench },
  windows: { label: "Windows", icon: AppWindow },
  doors: { label: "Doors", icon: DoorClosed },
  exterior: { label: "Wall Paint", icon: PaintBucket },
  // "garage" is purely the tile that opens the subsystem picker below (see
  // GARAGE_CATEGORIES), same as "hvac"/"structure" - no system is ever
  // actually saved under it.
  garage: { label: "Garage", icon: Warehouse },
  garage_door: { label: "Garage Door", icon: Warehouse },
  garage_door_opener: { label: "Garage Door Opener", icon: Cog },
  gutters: { label: "Gutters & Downspouts", icon: CloudRain },
  balcony: { label: "Balcony", icon: DoorOpen },
  deck: { label: "Deck", icon: Grid2x2 },
  // "garden" is now just the tile that opens the subsystem picker below
  // (see GARDEN_CATEGORIES) - kept as a real category too, since older
  // systems saved under it (before the split) still need a label and icon.
  garden: { label: "Garden / Backyard", icon: Trees },
  irrigation_system: { label: "Sprinkler/Irrigation System", icon: Droplets },
  outdoor_drainage: { label: "Outdoor Drainage", icon: WavesArrowDown },
  fence: { label: "Fences", icon: Fence },
  landscaping: { label: "Landscaping and Vegetation", icon: Shrub },
  pond: { label: "Ponds", icon: WavesHorizontal },
  fire_pit: { label: "Outdoor Fire Pit", icon: FlameKindling },
  pool: { label: "Swimming Pool", icon: WavesLadder },
  hot_tub: { label: "Hot Tub/Spa", icon: Bath },
  chimney: { label: "Chimney", icon: Flame },
  // "security" is purely the tile that opens the subsystem picker below
  // (see SECURITY_CATEGORIES) - no system is ever actually saved under it,
  // same as "hvac"/"structure"/"garage".
  security: { label: "Security and Access", icon: Shield },
  security_camera: { label: "Security Cameras", icon: Camera },
  video_doorbell: { label: "Video Doorbells", icon: Video },
  motion_detector: { label: "Motion Detector", icon: Radar },
  intrusion_alarm: { label: "Intrusion Alarm System", icon: Siren },
  smart_lock: { label: "Smart Lock and Door Access System", icon: LockKeyhole },
  security_lighting: { label: "Security Floodlights", icon: Spotlight },
  // "fire_safety" is purely the tile that opens the subsystem picker below
  // (see FIRE_SAFETY_CATEGORIES) - no system is ever actually saved under
  // it, same as "hvac"/"structure"/"garage"/"security".
  fire_safety: { label: "Fire and Life Safety", icon: Flame },
  // `hint` is the one-line description shown under the name in the picker
  // that opens from the tile above, for the ones people mix up.
  // "smoke_detector" now covers every kind of standalone alarm (smoke, CO,
  // gas, combos) - they are looked after the same way - and "fire_alarm"
  // covers the built-in system (alarm panel and sprinklers). The categories
  // they replaced are the RETIRED_CATEGORIES below.
  smoke_detector: { label: "Smoke, CO and Gas Alarms", icon: AlarmSmoke, hint: "Smoke, carbon monoxide and gas-leak alarms, battery-powered or hardwired" },
  fire_extinguisher: { label: "Fire Extinguisher", icon: FireExtinguisher, hint: "Portable extinguishers in the kitchen, garage, etc." },
  fire_alarm: { label: "Fire Alarm and Sprinkler System", icon: BellRing, hint: "A wired alarm panel with sirens or monitoring, and ceiling sprinklers" },
  co_detector: { label: "Carbon Monoxide Detection System", icon: Gauge },
  gas_detector: { label: "Gas and Combustible Gas Detection System", icon: TriangleAlert },
  fire_suppression: { label: "Fire Suppression System", icon: FireExtinguisher },
  radon_mitigation: { label: "Radon Mitigation System", icon: Radiation, hint: "The fan, pipe and gauge that vent radon from under the house" },
  emergency_supplies: { label: "Emergency Supplies and First-Aid Kit", icon: BriefcaseMedical, hint: "First-aid kit, water, food and flashlights" },
};

// A category value saved before the current list existed (e.g. renamed/removed
// options) falls back to this rather than crashing the row that renders it.
export const UNKNOWN_CATEGORY_META = { label: "Other", icon: Wrench };

// Systems that are part of the house itself (not something bought and
// installed later): installed the year the house was built, with no
// brand/model/serial, no AI label reading, and no warranty - just an
// optional photo.
export const HOUSE_BUILT_CATEGORIES = ["chimney"];
export const isHouseBuiltCategory = (category) => HOUSE_BUILT_CATEGORIES.includes(category);

// Install date for a house-built system: the year the house was built.
export function houseBuiltInstallDate(yearBuilt) {
  const year = parseInt(yearBuilt, 10);
  return Number.isFinite(year) && year > 0 ? `${String(year).padStart(4, "0")}-01-01` : "";
}

// Display name for a system: what it is, then its brand - "Water heater
// (Rheem)". The model number is no longer part of the name (it still has its
// own field and shows on the system's page).
//  - An appliance's `brand` holds the appliance's own name ("Dishwasher"), so
//    that alone is the name - "Appliance (Dishwasher)" would say it twice.
//  - Onboarding writes placeholder text into `brand` ("HVAC - Indoor Unit",
//    "Conventional tank water heater") until the user enters a real brand.
//    When the brand already contains the type's name it stands on its own.
//  - A system with no brand yet is just its type.
export function systemName(sys) {
  const label = CATEGORY_META[sys.category]?.label || "System";
  const brand = (sys.brand || "").trim();
  if (!brand) return label;
  if (sys.category === "appliance") return brand;
  if (brand.toLowerCase().includes(label.toLowerCase())) return brand;
  return `${label} (${brand})`;
}

// List rows and pickers use the same name now that the model is out of it -
// it's no longer long enough to need a shorter form. Kept as its own export so
// callers read the same as before.
export function systemShortName(sys) {
  return systemName(sys);
}

// Default "expected life" years per category, sourced from InterNACHI's
// home component life expectancy table (nachi.org/life-expectancy.htm).
// Where the source gives a range, this uses the midpoint, rounded to the
// nearest year. A few categories aren't covered by that table at all
// (ev_charger, balcony, garden) — those are this app's own best-effort
// estimate, not sourced from NACHI.
export const DEFAULT_LIFE_YEARS = {
  hvac_indoor: 20, // Furnace: 15-25 years
  hvac_outdoor: 14, // Condenser: 8-20 years
  water_heater: 9, // Water Heater (conventional): 6-12 years
  // "roof" is kept only so a system already under it (before it was split
  // into the subsystems below) still gets a default - no longer offered
  // when adding a new system.
  roof: 30, // Asphalt Shingles (architectural): 30 years
  roof_surface: 30, // Asphalt Shingles (architectural): 30 years
  roof_decking: 40, // not in the NACHI table — this app's own estimate (plywood/OSB sheathing, absent water damage)
  waterproofing: 20, // not in the NACHI table — this app's own estimate (underlayment/membrane)
  // "roof_ventilation" is kept only for the same reason as "roof" above -
  // it's now a group, split into "intake_vents"/"exhaust_vents" below.
  roof_ventilation: 20, // not in the NACHI table — this app's own estimate (ridge/soffit vents and attic fans)
  intake_vents: 20, // not in the NACHI table — this app's own estimate (soffit/gable/eave/fascia vents)
  exhaust_vents: 20, // not in the NACHI table — this app's own estimate (ridge/turbine vents and powered attic fans)
  plumbing: 50, // Water Line (copper/plastic): 50 years
  water_supply: 50, // Water Line (copper/plastic): 50 years
  toilet: 100, // Toilets, Bidets and Urinals: 100+ years
  faucet: 18, // Faucets and Spray Hose: 15-20 years
  sink: 8, // Enameled Steel Kitchen Sink: 5-10+ years
  sink_faucet: 15, // not in the NACHI table as one fixture — this app's own estimate, between a sink's and a faucet's
  shower_bathtub: 30, // not in the NACHI table — this app's own estimate (varies widely by material)
  sump_pump: 10, // not in the NACHI table — this app's own estimate (typical mechanical pump lifespan)
  sewage_ejector: 10, // not in the NACHI table — this app's own estimate (typical mechanical pump lifespan)
  electrical: 60, // Service Panel: 60 years
  electrical_panel: 60, // Service Panel: 60 years
  generator: 12, // Residential Propane Backup Generators: 12 years
  solar: 25, // Solar Panels: 20-30 years
  ev_charger: 10, // not in the NACHI table — this app's own estimate
  battery_storage: 12, // not in the NACHI table — this app's own estimate (typical home battery warranty/lifespan)
  windows: 14, // Double-Pane: 8-20 years
  doors: 20, // not in the NACHI table — this app's own estimate (exterior doors)
  exterior: 9, // Paint (exterior): 7-10 years
  garage_door: 23, // Garage Doors: 20-25 years
  garage_door_opener: 13, // Garage Door Openers: 10-15 years
  gutters: 30, // Aluminum Gutters, Downspouts, Soffit and Fascia (most common material): 20-40+ years
  balcony: 20, // not in the NACHI table — using Deck's "Structural Wood" as an analog
  deck: 20, // Structural Wood: 10-30 years
  garden: 20, // not in the NACHI table — using Wood Fencing as a proxy
  irrigation_system: 15, // not in the NACHI table — this app's own estimate (pipes last longer, but valves/heads wear sooner)
  outdoor_drainage: 25, // not in the NACHI table — this app's own estimate
  fence: 20, // Fencing (wood): 20 years
  landscaping: 15, // not in the NACHI table — this app's own estimate (ongoing renewal, not a fixed lifespan)
  pond: 15, // not in the NACHI table — this app's own estimate (liner/pump wear)
  fire_pit: 20, // not in the NACHI table — this app's own estimate
  pool: 20, // not in the NACHI table — this app's own estimate
  hot_tub: 15, // not in the NACHI table — this app's own estimate
  chimney: 50, // not in the NACHI table — this app's own estimate (masonry chimney, with periodic repairs)
  security_camera: 7, // not in the NACHI table — this app's own estimate (tech turnover, outdoor weather wear)
  video_doorbell: 5, // not in the NACHI table — this app's own estimate (battery/tech turnover)
  motion_detector: 10, // not in the NACHI table — this app's own estimate
  intrusion_alarm: 15, // not in the NACHI table — this app's own estimate (hardwired panel/system)
  smart_lock: 7, // not in the NACHI table — this app's own estimate (battery-powered electronic lock)
  security_lighting: 10, // not in the NACHI table — this app's own estimate (outdoor fixture with a motion sensor; LED bulbs outlast the housing and sensor)
  smoke_detector: 7, // not in the NACHI table — this app's own estimate: smoke alarms last about 10 years but CO and gas sensors wear out sooner (about 5-7), and this covers all three. The replace-by date is printed on each unit.
  co_detector: 7, // not in the NACHI table — this app's own estimate (typical manufacturer-rated sensor life)
  fire_extinguisher: 12, // not in the NACHI table — this app's own estimate (disposable units are typically good for 10-12 years)
  fire_suppression: 20, // not in the NACHI table — this app's own estimate
  fire_alarm: 20, // not in the NACHI table — this app's own estimate (alarm panel about 15 years, sprinkler piping and heads far longer)
  radon_mitigation: 10, // not in the NACHI table — this app's own estimate (the fan is the part that wears out, typically 5-15 years)
  gas_detector: 7, // not in the NACHI table — this app's own estimate (typical manufacturer-rated sensor life)
};

// Same idea, but per-appliance-name, since "appliance" is one shared
// category — matched the same way APPLIANCE_ICON_RULES matches an icon.
const DEFAULT_APPLIANCE_LIFE_YEARS_RULES = [
  [/range hood/i, 14], // Range/Oven Hood: 14 years
  [/garbage disposal|disposal/i, 12], // Disposal (food waste): 12 years
  [/refrigerator|fridge/i, 11], // Refrigerator: 9-13 years
  [/dishwasher/i, 9], // Dishwasher: 9 years
  [/washing machine|washer/i, 10], // Washing Machine: 5-15 years
  [/dryer/i, 13], // Dryer (clothes): 13 years
  [/microwave/i, 9], // Microwave Oven: 9 years
  [/oven|\brange\b/i, 14], // Gas Oven: 10-18 years / Electric Range: 13-15 years
  [/freezer/i, 15], // Freezer: 10-20 years
  [/water softener|softener/i, 20], // Water Softener: 20 years
  // Not in the NACHI table — this app's own estimates. "Dehumidifier" is
  // checked before "humidifier" since it would otherwise match that rule too.
  [/\btv\b|television/i, 7],
  [/air fryer|\bfryer\b/i, 5],
  [/air purifier|purifier/i, 7],
  [/dehumidifier/i, 8],
  [/humidifier/i, 7],
  [/space heater/i, 8],
  [/wine cooler|wine fridge/i, 10],
  [/ice maker/i, 8],
  [/vacuum/i, 8],
];
const DEFAULT_APPLIANCE_LIFE_YEARS_FALLBACK = 10;

// Best-guess default "expected life" for a system, used to pre-fill the
// field rather than leaving it blank or always defaulting to the same
// flat number regardless of what kind of system this is.
export function defaultExpectedLifeYears(category, brand) {
  if (category === "appliance") {
    if (!brand) return null;
    return DEFAULT_APPLIANCE_LIFE_YEARS_RULES.find(([pattern]) => pattern.test(brand))?.[1] ?? DEFAULT_APPLIANCE_LIFE_YEARS_FALLBACK;
  }
  return DEFAULT_LIFE_YEARS[category] ?? null;
}

// Every "appliance" system shares one generic category, so CATEGORY_META
// alone can't tell a fridge from a dryer — match on the name instead
// (brand holds the appliance name for this category, e.g. "Refrigerator",
// "Dishwasher 2"). Most specific patterns first, since "Range Hood" would
// otherwise also match the bare "range" rule for Oven/Range.
const APPLIANCE_ICON_RULES = [
  [/range hood/i, Fan],
  [/garbage disposal|disposal/i, Trash2],
  [/refrigerator|fridge/i, Refrigerator],
  [/dishwasher/i, UtensilsCrossed],
  [/washing machine|washer/i, WashingMachine],
  [/dryer/i, Wind],
  [/microwave/i, Microwave],
  [/oven|\brange\b/i, Flame],
  [/freezer/i, Snowflake],
  [/water softener|softener/i, Droplets],
  [/\btv\b|television/i, Tv],
  [/air fryer|\bfryer\b/i, CookingPot],
  [/air purifier|purifier/i, AirVent],
  // "Dehumidifier" is checked before "humidifier" since it would otherwise match that rule too.
  [/dehumidifier/i, Fan],
  [/humidifier/i, Droplets],
  [/space heater/i, Heater],
  [/wine cooler|wine fridge/i, Wine],
  [/ice maker/i, Snowflake],
  [/vacuum/i, RobotVacuum],
];

// Also used by the Appliances picker in ItemFormScreen to show the right
// icon for each suggested appliance before one is actually added.
export function applianceIcon(name) {
  if (!name) return Wrench;
  return APPLIANCE_ICON_RULES.find(([pattern]) => pattern.test(name))?.[1] || Wrench;
}

// Icon for a system row — same as its category icon, except "appliance"
// systems get a name-specific icon so a fridge doesn't look like a dryer.
export function systemIcon(sys) {
  if (sys.category === "appliance") return applianceIcon(sys.brand);
  return CATEGORY_META[sys.category]?.icon || Wrench;
}

// Keeps a typed task name to roughly a line and a half on the task list
// cards, so it never gets cut off there - the list always wraps instead of
// truncating, but a name longer than this would still run past that. Set
// above the longest built-in common-task title (COMMON_SYSTEM_TASKS below)
// so editing an imported task never finds its own name already over the cap.
export const TASK_TITLE_MAX_LENGTH = 80;

export const RECURRENCE_OPTIONS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "quarterly", label: "Quarterly" },
  { key: "semiannually", label: "Semi-annually" },
  { key: "annually", label: "Annually" },
];

const RECURRENCE_LABEL = Object.fromEntries(RECURRENCE_OPTIONS.map((r) => [r.key, r.label]));

// Suggested maintenance tasks per system category, with how often each
// typically needs doing — offered when importing tasks for a system rather
// than typing them in one at a time.
export const COMMON_SYSTEM_TASKS = {
  hvac_indoor: [
    { title: "Replace air filter", recurrence: "quarterly" },
    { title: "Professional HVAC tune-up", recurrence: "annually" },
    { title: "Clean indoor coil", recurrence: "annually" },
  ],
  hvac_outdoor: [
    { title: "Clean outdoor condenser coil", recurrence: "semiannually" },
    { title: "Clear debris around unit", recurrence: "quarterly" },
    { title: "Check refrigerant lines", recurrence: "annually" },
  ],
  water_heater: [
    { title: "Flush water heater tank", recurrence: "annually" },
    { title: "Test temperature & pressure relief valve", recurrence: "annually" },
    { title: "Inspect anode rod", recurrence: "annually" },
  ],
  // "Clean gutters" used to live here too, back when gutters had no system
  // of their own to belong to — now that they do (see "gutters" below),
  // it'd otherwise be suggested twice for a house with both.
  // "roof" is kept only so a system already under it (before it was split
  // into the subsystems below) still gets suggested tasks - no longer
  // offered when adding a new system.
  roof: [{ title: "Inspect roof for damage", recurrence: "annually" }],
  roof_surface: [{ title: "Inspect for damaged, missing, or curling shingles", recurrence: "annually" }],
  roof_decking: [{ title: "Inspect decking/sheathing for soft spots or water damage", recurrence: "annually" }],
  waterproofing: [{ title: "Inspect flashing, underlayment & seals for leaks", recurrence: "annually" }],
  // "roof_ventilation" is kept only for the same reason as "roof" above -
  // it's now a group, split into "intake_vents"/"exhaust_vents" below.
  roof_ventilation: [
    { title: "Clear debris from vents", recurrence: "semiannually" },
    { title: "Check attic fan operation", recurrence: "annually" },
  ],
  intake_vents: [{ title: "Clear debris from vents", recurrence: "semiannually" }],
  exhaust_vents: [
    { title: "Clear debris from vents", recurrence: "semiannually" },
    { title: "Check attic fan operation", recurrence: "annually" },
  ],
  garage_door: [{ title: "Lubricate rollers, bearings, hinges as specified by manufacturer", recurrence: "annually" }],
  garage_door_opener: [
    { title: "Test auto-reverse safety sensors", recurrence: "semiannually" },
    { title: "Lubricate chain/screw drive & check belt tension", recurrence: "annually" },
  ],
  gutters: [
    { title: "Clean gutters", recurrence: "semiannually" },
    { title: "Inspect for leaks", recurrence: "annually" },
    { title: "Inspect downspouts for blockages", recurrence: "annually" },
  ],
  // "plumbing", "faucet", and "sink" are kept only so a system already
  // under one of those (before they were split/merged below) still gets
  // suggested tasks — no longer offered when adding a new system.
  plumbing: [
    { title: "Inspect for leaks", recurrence: "semiannually" },
    { title: "Check water pressure", recurrence: "annually" },
    { title: "Remove and clean the faucet aerators", recurrence: "semiannually" },
  ],
  water_supply: [
    { title: "Inspect for leaks", recurrence: "semiannually" },
    { title: "Check water pressure", recurrence: "annually" },
  ],
  toilet: [
    { title: "Check for leaks & running water", recurrence: "semiannually" },
    { title: "Check toilet flapper and internal hardware for rot or leaks", recurrence: "annually" },
  ],
  faucet: [{ title: "Check for drips & clean aerator", recurrence: "semiannually" }],
  sink: [
    { title: "Check for leaks under sink", recurrence: "semiannually" },
    { title: "Remove and clean the faucet aerators", recurrence: "semiannually" },
  ],
  sink_faucet: [
    { title: "Check for leaks under sink & drips at faucet", recurrence: "semiannually" },
    { title: "Remove and clean the faucet aerator", recurrence: "semiannually" },
  ],
  shower_bathtub: [
    { title: "Check caulking & grout for cracks or leaks", recurrence: "semiannually" },
    { title: "Clean showerhead & drain", recurrence: "semiannually" },
  ],
  sump_pump: [
    { title: "Test pump by pouring water into the pit", recurrence: "semiannually" },
    { title: "Clean pit & inspect check valve", recurrence: "annually" },
  ],
  sewage_ejector: [
    { title: "Test pump & float switch", recurrence: "semiannually" },
    { title: "Inspect check valve & vent", recurrence: "annually" },
  ],
  // "electrical" is kept only so a system already under it (before the
  // split below) still gets suggested tasks - no longer offered when
  // adding a new system.
  electrical: [
    { title: "Test smoke & CO detectors", recurrence: "monthly" },
    { title: "Test GFCI outlets", recurrence: "semiannually" },
    { title: "Inspect electrical panel", recurrence: "annually" },
  ],
  electrical_panel: [
    { title: "Test smoke & CO detectors", recurrence: "monthly" },
    { title: "Test GFCI outlets", recurrence: "semiannually" },
    { title: "Inspect electrical panel", recurrence: "annually" },
  ],
  generator: [
    { title: "Run generator self-test", recurrence: "monthly" },
    { title: "Change oil & filter", recurrence: "annually" },
  ],
  solar: [
    { title: "Clean solar panels", recurrence: "semiannually" },
    { title: "Inspect panels & wiring", recurrence: "annually" },
  ],
  ev_charger: [{ title: "Inspect charging cable & connector", recurrence: "semiannually" }],
  battery_storage: [
    { title: "Check battery health via manufacturer app", recurrence: "semiannually" },
    { title: "Inspect connections & ventilation", recurrence: "annually" },
  ],
  appliance: [
    { title: "Clean filter/coils", recurrence: "quarterly" },
    { title: "Deep clean", recurrence: "semiannually" },
  ],
  windows: [{ title: "Inspect seals & caulking", recurrence: "annually" }],
  doors: [{ title: "Check weatherstripping & hardware", recurrence: "annually" }],
  exterior: [{ title: "Inspect exterior paint/siding", recurrence: "annually" }],
  balcony: [{ title: "Inspect structure & railing", recurrence: "annually" }],
  deck: [
    { title: "Inspect boards & railing", recurrence: "semiannually" },
    { title: "Reseal/stain deck", recurrence: "annually" },
  ],
  // "garden" is kept only so a system already under it (before the split
  // below) still gets suggested tasks - no longer offered when adding a
  // new system.
  garden: [{ title: "Trim trees & shrubs away from house", recurrence: "semiannually" }],
  irrigation_system: [
    { title: "Check for leaks & clogged sprinkler heads", recurrence: "semiannually" },
    { title: "Winterize system", recurrence: "annually" },
  ],
  outdoor_drainage: [{ title: "Clear debris from drains & swales", recurrence: "semiannually" }],
  fence: [{ title: "Inspect posts & hardware for rot or rust", recurrence: "annually" }],
  landscaping: [{ title: "Trim trees & shrubs away from house", recurrence: "semiannually" }],
  pond: [{ title: "Clean filter & check pump", recurrence: "semiannually" }],
  fire_pit: [{ title: "Clear ash & inspect for cracks", recurrence: "annually" }],
  pool: [
    { title: "Clean filter & test water chemistry", recurrence: "monthly" },
    { title: "Open/close pool for the season", recurrence: "semiannually" },
  ],
  hot_tub: [
    { title: "Clean filter & test water chemistry", recurrence: "monthly" },
    { title: "Drain & refill", recurrence: "quarterly" },
  ],
  chimney: [{ title: "Inspect and clean chimney", recurrence: "annually" }],
  security_camera: [
    { title: "Clean lens & check field of view", recurrence: "semiannually" },
    { title: "Check firmware updates & connectivity", recurrence: "annually" },
  ],
  video_doorbell: [
    { title: "Clean lens & test chime", recurrence: "semiannually" },
    { title: "Check or replace battery", recurrence: "annually" },
  ],
  motion_detector: [
    { title: "Test sensor & replace battery", recurrence: "semiannually" },
    { title: "Clean lens & verify detection range", recurrence: "annually" },
  ],
  intrusion_alarm: [
    { title: "Test system & backup battery", recurrence: "semiannually" },
    { title: "Professional inspection", recurrence: "annually" },
  ],
  smart_lock: [
    { title: "Replace batteries & test manual key override", recurrence: "semiannually" },
    { title: "Check for firmware updates", recurrence: "annually" },
  ],
  security_lighting: [
    { title: "Test motion sensor & replace burnt-out bulbs", recurrence: "semiannually" },
    { title: "Clean fixture & sensor lens, check aim", recurrence: "annually" },
  ],
  // Fire-safety guidance is to test alarms every month, and to change the
  // batteries about once a year (sealed 10-year units have none to change).
  smoke_detector: [
    { title: "Press the test button on each alarm", recurrence: "monthly" },
    { title: "Replace batteries (skip if sealed 10-year alarm)", recurrence: "annually" },
    { title: "Vacuum or dust the alarms", recurrence: "annually" },
  ],
  co_detector: [
    { title: "Press the test button on each alarm", recurrence: "monthly" },
    { title: "Replace batteries (skip if sealed 10-year alarm)", recurrence: "annually" },
    { title: "Vacuum or dust the detector", recurrence: "annually" },
  ],
  fire_extinguisher: [
    { title: "Check gauge is in the green & pin and seal are intact", recurrence: "monthly" },
    { title: "Check expiry date or service tag; replace or recharge if due", recurrence: "annually" },
  ],
  radon_mitigation: [
    { title: "Check the gauge (manometer) & that the fan is running", recurrence: "quarterly" },
    { title: "Retest radon levels (at least every 2 years)", recurrence: "annually" },
  ],
  emergency_supplies: [
    { title: "Check expiry dates on first-aid items, water & food", recurrence: "semiannually" },
    { title: "Test flashlights & replace batteries", recurrence: "semiannually" },
  ],
  fire_suppression: [
    { title: "Visually inspect pressure gauge & tamper seals", recurrence: "quarterly" },
    { title: "Professional inspection & test", recurrence: "annually" },
  ],
  fire_alarm: [
    { title: "Test alarm panel & backup battery", recurrence: "semiannually" },
    { title: "Check sprinkler main valve is open & gauge pressure is normal", recurrence: "quarterly" },
    { title: "Check sprinkler heads are clear, unpainted & undamaged", recurrence: "semiannually" },
    { title: "Professional inspection & test", recurrence: "annually" },
  ],
  gas_detector: [
    { title: "Test sensor & replace battery", recurrence: "semiannually" },
    { title: "Vacuum or dust the detector", recurrence: "annually" },
  ],
};

// Same idea as DEFAULT_APPLIANCE_LIFE_YEARS_RULES/APPLIANCE_ICON_RULES —
// "appliance" is one shared category, so a task specific to one kind (e.g.
// a fridge's door gasket) is matched on name instead of listed in
// COMMON_SYSTEM_TASKS.appliance above, where it would otherwise be
// suggested for every appliance.
const COMMON_APPLIANCE_TASK_RULES = [
  [/refrigerator|fridge/i, [{ title: "Clean rubber door gasket", recurrence: "quarterly" }]],
  [/dehumidifier/i, [{ title: "Empty & clean water tank", recurrence: "monthly" }]],
  [/humidifier/i, [{ title: "Clean tank & descale", recurrence: "monthly" }]],
  [/air purifier|purifier/i, [{ title: "Replace or clean filter", recurrence: "quarterly" }]],
  [/vacuum/i, [{ title: "Empty bin & clean filter", recurrence: "monthly" }]],
  // A clogged dryer vent is a leading cause of house fires.
  [/dryer/i, [{ title: "Clean dryer vent duct", recurrence: "annually" }]],
];

// The common tasks to suggest for one system: its category's list, plus —
// for "appliance" systems — whichever name-specific tasks match its brand
// (which holds the appliance's own name for this category, e.g.
// "Refrigerator"; see systemIcon above).
export function commonSystemTasks(sys) {
  const base = COMMON_SYSTEM_TASKS[sys.category] || [];
  if (sys.category !== "appliance" || !sys.brand) return base;
  const extra = COMMON_APPLIANCE_TASK_RULES.find(([pattern]) => pattern.test(sys.brand))?.[1] || [];
  return [...base, ...extra];
}

export function recurrenceLabel(key) {
  return RECURRENCE_LABEL[key] || key;
}

// The subsystems offered under the "Plumbing" tile when adding a new system
// (see the plumbing picker in ItemFormScreen) - picking one just sets that
// category directly, same as any other tile, Plumbing is only the grouping.
export const PLUMBING_CATEGORIES = ["water_supply", "toilet", "sink_faucet", "shower_bathtub", "sump_pump", "sewage_ejector"];

// Same idea for the "Electrical" tile - the panel/wiring itself is just one
// of its subsystems now, alongside generator, solar, EV charger and battery
// storage (each already its own category; onboarding still walks through
// generator/solar/EV charger as their own dedicated steps, unrelated to this
// grouping in the add-system picker).
export const ELECTRICAL_CATEGORIES = ["electrical_panel", "generator", "solar", "ev_charger", "battery_storage"];

// Same idea for the "Structure" tile. Deck and Garden stay as their own
// standalone tiles - not folded in here (Garage Door moved to its own
// "Garage" grouping instead - see GARAGE_CATEGORIES). "Roof" is itself a
// nested group now - see ROOF_CATEGORIES (which is also where Gutters &
// Downspouts moved, no longer a standalone tile of its own).
export const STRUCTURE_CATEGORIES = ["roof", "windows", "doors", "exterior", "balcony", "chimney"];

// The subsystems offered under the "Roof" tile, nested one level inside
// "Structure" - picking "Roof" from STRUCTURE_CATEGORIES opens this list
// instead of setting a category directly, same idea as Structure itself
// (see categoryPickerFor and groupPickers in ItemFormScreen). "gutters" is
// a real, standalone category (see CATEGORY_META) that simply lives here
// now instead of on the main grid. "roof_ventilation" is itself a further
// nested group, same idea one level deeper - see ROOF_VENTILATION_CATEGORIES.
export const ROOF_CATEGORIES = ["roof_surface", "roof_decking", "waterproofing", "roof_ventilation", "gutters"];

// The subsystems offered under the "Roof Ventilation" tile, nested one
// level inside "Roof" - picking "Roof Ventilation" from ROOF_CATEGORIES
// opens this list instead of setting a category directly, same idea as
// Roof itself.
export const ROOF_VENTILATION_CATEGORIES = ["intake_vents", "exhaust_vents"];

// Every real, savable roof subsystem category - i.e. everything that can
// end up as a system's actual `category`, as opposed to "roof" and
// "roof_ventilation" themselves, which are purely group tiles (see
// ROOF_CATEGORIES/ROOF_VENTILATION_CATEGORIES). None of these get a
// Location field (see system-fields.js) - the location is the roof itself.
export const ROOF_LEAF_CATEGORIES = [
  ...ROOF_CATEGORIES.filter((c) => c !== "roof_ventilation"),
  ...ROOF_VENTILATION_CATEGORIES,
];

// What a "roof_surface" system is made of - shown as its own dropdown in
// ItemFields (not the generic SystemTypePicker/FORM_TYPE_SETS machinery in
// system-types.js, which also writes a placeholder into `brand` for
// onboarding's guided walkthroughs - this is just a plain field). The key,
// not the label, is stored in `systemType` - see 0033_system_type.sql.
const ROOF_SURFACE_TYPES = [
  { key: "asphalt_shingles", label: "Asphalt Shingles" },
  { key: "architectural_shingles", label: "Architectural (Dimensional) Shingles" },
  { key: "metal", label: "Metal Roofing" },
  { key: "clay_concrete_tile", label: "Clay or Concrete Tile" },
  { key: "slate", label: "Slate" },
  { key: "wood_shake", label: "Wood Shake/Shingle" },
  { key: "flat_membrane", label: "Flat/Membrane (TPO, EPDM, PVC)" },
  { key: "built_up", label: "Built-Up Roofing (BUR)" },
  { key: "green_roof", label: "Green/Vegetative Roof" },
  { key: "other", label: "Other" },
];

// Same idea for "roof_decking" - what the sheathing under the surface is made of.
const ROOF_DECKING_TYPES = [
  { key: "plywood", label: "Plywood" },
  { key: "osb", label: "OSB (Oriented Strand Board)" },
  { key: "plank", label: "Plank/Board Decking (Skip Sheathing)" },
  { key: "tongue_groove", label: "Tongue-and-Groove" },
  { key: "concrete", label: "Concrete" },
  { key: "metal", label: "Metal Decking" },
  { key: "other", label: "Other" },
];

// What kind of vent an "intake_vents" system is - air entering the attic.
const INTAKE_VENT_TYPES = [
  { key: "soffit_vent", label: "Soffit Vents" },
  { key: "gable_vent", label: "Gable Vents" },
  { key: "eave_vent", label: "Eave Vents" },
  { key: "fascia_vent", label: "Fascia Vents" },
];

// Same idea for "exhaust_vents" - air leaving the attic. "Gable Vents" can
// serve either role, so it's offered in both lists rather than forced into
// one - see INTAKE_VENT_TYPES above.
const EXHAUST_VENT_TYPES = [
  { key: "ridge_vent", label: "Ridge Vents" },
  { key: "static_box_vent", label: "Static/Box Vents" },
  { key: "turbine_vent", label: "Turbine Vents" },
  { key: "powered_attic_fan", label: "Powered Attic Fans" },
  { key: "off_ridge_vent", label: "Off-Ridge Vents" },
  { key: "gable_vent", label: "Gable Vents" },
];

// What profile a "gutters" system's gutters are - its own dropdown in
// ItemFields, stored in the generic `gutter_type` column (see
// 0038_system_gutter_downspout_type.sql). "General" comes first for
// anyone who doesn't know or care which profile theirs is.
export const GUTTER_TYPES = [
  { key: "general", label: "General" },
  { key: "k_style", label: "K-Style" },
  { key: "half_round", label: "Half-Round" },
  { key: "box", label: "Box/Custom Fascia" },
  { key: "european", label: "European/Ogee" },
];

// Same idea for the downspouts - a gutter and its downspouts can be
// different profiles, so this is tracked separately (see `downspout_type`
// in the same migration).
export const DOWNSPOUT_TYPES = [
  { key: "general", label: "General" },
  { key: "rectangular", label: "Rectangular (Corrugated)" },
  { key: "round", label: "Round (Corrugated or Smooth)" },
  { key: "decorative_round", label: "Decorative Round" },
];

// Which roof subsystems get a plain "type" dropdown instead of the generic
// SystemTypePicker - see system-fields.js, which also gives the other
// subsystems (waterproofing, gutters) and the non-roof types theirs.
export const ROOF_TYPE_FIELDS = {
  roof_surface: { label: "Roof surface type", options: ROOF_SURFACE_TYPES },
  roof_decking: { label: "Roof decking type", options: ROOF_DECKING_TYPES },
  intake_vents: { label: "Vent type", options: INTAKE_VENT_TYPES },
  exhaust_vents: { label: "Vent type", options: EXHAUST_VENT_TYPES },
};

// Which details each roof subsystem asks for - none has a model or serial
// number, only a type, a condition and sometimes a size - is in
// system-fields.js, which reads ROOF_TYPE_FIELDS and ROOF_PHOTO_LABELS below.

// How roof subsystems handle a photo, since none of them have a
// manufacturer label to read (so none gets the usual "Label photos" + AI
// auto-fill): "roof_surface" still gets one plain photo of its own (just
// labeled differently, see ItemFields); the rest skip the photo section
// entirely - "roof_decking", "waterproofing", "intake_vents" and
// "exhaust_vents" sit under (or inside) the roof surface where they can't
// be seen or photographed anyway, and "gutters" simply doesn't need one.
export const ROOF_PHOTO_LABELS = {
  roof_surface: "Roof photo",
  roof_decking: null,
  waterproofing: null,
  intake_vents: null,
  exhaust_vents: null,
  gutters: null,
};

// Same idea for the "Garage" tile.
export const GARAGE_CATEGORIES = ["garage_door", "garage_door_opener"];

// Same idea for the "Garden / Backyard" tile - "landscaping" is the direct
// successor to the old generic "garden" category (see the note on it in
// CATEGORY_META above).
export const GARDEN_CATEGORIES = [
  "deck", "irrigation_system", "outdoor_drainage", "fence", "landscaping", "pond", "fire_pit", "pool", "hot_tub",
];

// Same idea for the "Security and Access" tile.
export const SECURITY_CATEGORIES = ["security_camera", "video_doorbell", "motion_detector", "intrusion_alarm", "smart_lock", "security_lighting"];

// Same idea for the "Fire and Life Safety" tile.
export const FIRE_SAFETY_CATEGORIES = ["smoke_detector", "fire_extinguisher", "fire_alarm", "radon_mitigation", "emergency_supplies"];

// Categories that were merged into others (see the note in CATEGORY_META) -
// no longer offered when adding a system, but kept so a system already saved
// under one still has a label, an icon and suggested tasks.
export const RETIRED_CATEGORIES = ["co_detector", "gas_detector", "fire_suppression"];

// Suggested appliance names offered under the "Appliance" tile - unlike
// Plumbing/Electrical, these aren't separate categories (every one of them
// is still category "appliance", with the name in `brand`), so picking one
// just pre-fills that field. See the appliance picker in ItemFormScreen.
export const APPLIANCE_NAMES = [
  "Oven", "Dishwasher", "Standalone Fridge", "Garbage Disposal", "Washer", "Dryer", "TV", "Microwave",
  "Air Fryer", "Air Purifier", "Air Humidifier", "Space Heater", "Standalone Freezer", "Wine Cooler",
  "Ice Maker", "Dehumidifier", "Vacuum Cleaner", "Mini Fridge", "Integrated Fridge and Freezer",
];

// Which categories each onboarding step offers, and in which order they're
// walked through after the property step.
export const ONBOARDING_SYSTEM_CATEGORIES = ["hvac_indoor", "hvac_outdoor", "water_heater", "plumbing", "electrical"];
export const ONBOARDING_STRUCTURE_CATEGORIES = [
  "roof", "windows", "doors", "exterior", "balcony", "deck", "garden", "gutters",
  "irrigation_system", "outdoor_drainage", "fence", "landscaping", "pond", "fire_pit", "pool", "hot_tub",
];
export const ONBOARDING_FIXTURE_CATEGORIES = PLUMBING_CATEGORIES;

export const FILTER_OPTIONS = [
  { key: "1in", label: '1" filter', days: 60 },
  { key: "4in", label: '4" media filter', days: 180 },
  { key: "5in", label: '5" media filter', days: 270 },
  { key: "unsure", label: "Not sure", days: 90 },
];

export const STATUS_COLOR = {
  green: "#3B6D11",
  yellow: "#BA7517",
  red: "#A32D2D",
};

export const STATUS_BG = {
  green: "#EAF3DE",
  yellow: "#FAEEDA",
  red: "#FCEBEB",
};

export const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "",
    features: [
      "1 property",
      "Up to 10 appliances/systems",
      "10 AI questions per day",
      "10 AI auto-fills in total",
      "Tasks, reminders & documents",
      "Costs: spending & 12-month forecast",
    ],
  },
  {
    id: "plus",
    name: "Plus",
    price: "$4.99",
    period: "/month",
    features: [
      "Unlimited appliances/systems",
      "Unlimited AI questions",
      "Unlimited AI auto-fill",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: "$49.99",
    period: "/year",
    features: ["Everything in Plus", "Billed annually — about 2 months free vs. monthly"],
  },
  {
    id: "lifetime",
    name: "Lifetime",
    price: "$79.99",
    period: " once",
    features: ["Everything in Premium", "One-time payment, no recurring billing"],
    highlight: true,
  },
];
