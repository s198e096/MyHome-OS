import {
  Home, Wind, Droplet, Droplets, Zap, Wrench, AppWindow, PaintBucket, DoorOpen, Warehouse, Grid2x2, Trees, Toilet, Faucet, PlugZap, Sun, EvCharger,
  Refrigerator, WashingMachine, Microwave, Flame, Snowflake, Trash2, Fan, UtensilsCrossed, CloudRain, Bath, WavesArrowDown, WavesArrowUp,
} from "lucide-react-native";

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
  roof: { label: "Roof", icon: Home },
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
  electrical: { label: "Electrical", icon: Zap },
  generator: { label: "Backup Generator", icon: PlugZap },
  solar: { label: "Solar Panels", icon: Sun },
  ev_charger: { label: "EV Charger", icon: EvCharger },
  appliance: { label: "Appliance", icon: Wrench },
  windows: { label: "Windows", icon: AppWindow },
  exterior: { label: "Exterior / Paint", icon: PaintBucket },
  garage_door: { label: "Garage Door", icon: Warehouse },
  gutters: { label: "Gutters & Downspouts", icon: CloudRain },
  balcony: { label: "Balcony", icon: DoorOpen },
  deck: { label: "Deck", icon: Grid2x2 },
  garden: { label: "Garden / Backyard", icon: Trees },
  chimney: { label: "Chimney", icon: Flame },
};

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
  roof: 30, // Asphalt Shingles (architectural): 30 years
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
  generator: 12, // Residential Propane Backup Generators: 12 years
  solar: 25, // Solar Panels: 20-30 years
  ev_charger: 10, // not in the NACHI table — this app's own estimate
  windows: 14, // Double-Pane: 8-20 years
  exterior: 9, // Paint (exterior): 7-10 years
  garage_door: 23, // Garage Doors: 20-25 years
  gutters: 30, // Aluminum Gutters, Downspouts, Soffit and Fascia (most common material): 20-40+ years
  balcony: 20, // not in the NACHI table — using Deck's "Structural Wood" as an analog
  deck: 20, // Structural Wood: 10-30 years
  garden: 20, // not in the NACHI table — using Wood Fencing as a proxy
  chimney: 50, // not in the NACHI table — this app's own estimate (masonry chimney, with periodic repairs)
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
];

function applianceIcon(name) {
  if (!name) return Wrench;
  return APPLIANCE_ICON_RULES.find(([pattern]) => pattern.test(name))?.[1] || Wrench;
}

// Icon for a system row — same as its category icon, except "appliance"
// systems get a name-specific icon so a fridge doesn't look like a dryer.
export function systemIcon(sys) {
  if (sys.category === "appliance") return applianceIcon(sys.brand);
  return CATEGORY_META[sys.category]?.icon || Wrench;
}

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
  roof: [{ title: "Inspect roof for damage", recurrence: "annually" }],
  garage_door: [{ title: "Lubricate rollers, bearings, hinges as specified by manufacturer", recurrence: "annually" }],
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
  electrical: [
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
  appliance: [
    { title: "Clean filter/coils", recurrence: "quarterly" },
    { title: "Deep clean", recurrence: "semiannually" },
  ],
  windows: [{ title: "Inspect seals & caulking", recurrence: "annually" }],
  exterior: [{ title: "Inspect exterior paint/siding", recurrence: "annually" }],
  balcony: [{ title: "Inspect structure & railing", recurrence: "annually" }],
  deck: [
    { title: "Inspect boards & railing", recurrence: "semiannually" },
    { title: "Reseal/stain deck", recurrence: "annually" },
  ],
  garden: [{ title: "Trim trees & shrubs away from house", recurrence: "semiannually" }],
  chimney: [{ title: "Inspect and clean chimney", recurrence: "annually" }],
};

// Same idea as DEFAULT_APPLIANCE_LIFE_YEARS_RULES/APPLIANCE_ICON_RULES —
// "appliance" is one shared category, so a task specific to one kind (e.g.
// a fridge's door gasket) is matched on name instead of listed in
// COMMON_SYSTEM_TASKS.appliance above, where it would otherwise be
// suggested for every appliance.
const COMMON_APPLIANCE_TASK_RULES = [
  [/refrigerator|fridge/i, [{ title: "Clean rubber door gasket", recurrence: "quarterly" }]],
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

// Which categories each onboarding step offers, and in which order they're
// walked through after the property step.
export const ONBOARDING_SYSTEM_CATEGORIES = ["hvac_indoor", "hvac_outdoor", "water_heater", "plumbing", "electrical"];
export const ONBOARDING_STRUCTURE_CATEGORIES = ["roof", "windows", "exterior", "balcony", "deck", "garden", "gutters"];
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
