import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  CATEGORY_META,
  PLUMBING_CATEGORIES,
  ELECTRICAL_CATEGORIES,
  STRUCTURE_CATEGORIES,
  ROOF_CATEGORIES,
  ROOF_VENTILATION_CATEGORIES,
  GARAGE_CATEGORIES,
  GARDEN_CATEGORIES,
  SECURITY_CATEGORIES,
  FIRE_SAFETY_CATEGORIES,
  APPLIANCE_NAMES,
  applianceIcon,
} from "../lib/constants.js";

// Groups that open a sub-list instead of setting a category directly. "roof"
// nests inside "structure", and "roof_ventilation" nests inside "roof" -
// rendering just walks into whichever one is active (see GROUPS lookups
// below), so the extra nesting needs no special-casing here. HVAC isn't here:
// it doesn't open a sub-list of its own categories, it starts the HVAC
// configuration wizard (see onPickHvac).
const GROUPS = {
  structure: { label: CATEGORY_META.structure.label, categories: STRUCTURE_CATEGORIES },
  roof: { label: CATEGORY_META.roof.label, categories: ROOF_CATEGORIES },
  roof_ventilation: { label: CATEGORY_META.roof_ventilation.label, categories: ROOF_VENTILATION_CATEGORIES },
  plumbing: { label: CATEGORY_META.plumbing.label, categories: PLUMBING_CATEGORIES },
  electrical: { label: CATEGORY_META.electrical.label, categories: ELECTRICAL_CATEGORIES },
  garage: { label: CATEGORY_META.garage.label, categories: GARAGE_CATEGORIES },
  garden: { label: CATEGORY_META.garden.label, categories: GARDEN_CATEGORIES },
  security: { label: CATEGORY_META.security.label, categories: SECURITY_CATEGORIES },
  fire_safety: { label: CATEGORY_META.fire_safety.label, categories: FIRE_SAFETY_CATEGORIES },
};

// The top "what type of system is this?" grid. "water_heater" is a plain
// leaf category; "appliance" opens the APPLIANCE_NAMES list instead of a
// GROUPS category list; everything else is a group key from GROUPS above.
const TOP_TILES = ["hvac", "water_heater", "structure", "plumbing", "electrical", "appliance", "garage", "garden", "security", "fire_safety"];

function Tile({ label, hint, Icon, nested, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white text-left"
      style={{ border: "1px solid #E0E8D3" }}
    >
      {Icon && <Icon size={16} color="#5F5B50" className="flex-shrink-0" />}
      <span className="flex-1 min-w-0">
        <div className="text-[15.5px] text-stone-800">{label}</div>
        {hint && <div className="text-[12.5px] text-stone-400">{hint}</div>}
      </span>
      {nested && <ChevronRight size={15} color="#9C978C" />}
    </button>
  );
}

// Lets a new system pick its type first, via a grid of tiles (some of which
// open a nested sub-list), instead of a flat dropdown of every category at
// once. `onPick(category, extra)` fires once a real, savable category is
// chosen - `extra` carries `{ brand }` when picking an appliance name should
// pre-fill the Brand field. `onPickHvac()` fires instead when "HVAC" is
// tapped - it doesn't pick a category by itself (see the HVAC wizard in
// ItemFormScreen). `onBack` is called when backing out of the very top of
// the grid (i.e. abandoning the add-system flow entirely).
export default function SystemTypePicker({ onPick, onPickHvac, onBack }) {
  const [groupStack, setGroupStack] = useState([]);
  const activeGroup = groupStack[groupStack.length - 1] || null;

  function back() {
    if (groupStack.length) setGroupStack((gs) => gs.slice(0, -1));
    else onBack();
  }

  let title = "What type of system is this?";
  let tiles;

  if (!activeGroup) {
    tiles = TOP_TILES.map((key) => {
      if (key === "hvac") {
        return <Tile key={key} label={CATEGORY_META.hvac.label} Icon={CATEGORY_META.hvac.icon} nested onClick={onPickHvac} />;
      }
      if (key === "appliance") {
        return <Tile key={key} label={CATEGORY_META.appliance.label} Icon={CATEGORY_META.appliance.icon} nested onClick={() => setGroupStack(["appliance"])} />;
      }
      if (GROUPS[key]) {
        return <Tile key={key} label={GROUPS[key].label} Icon={CATEGORY_META[key].icon} nested onClick={() => setGroupStack([key])} />;
      }
      const meta = CATEGORY_META[key];
      return <Tile key={key} label={meta.label} hint={meta.hint} Icon={meta.icon} onClick={() => onPick(key)} />;
    });
  } else if (activeGroup === "appliance") {
    title = "Which appliance?";
    tiles = APPLIANCE_NAMES.map((name) => (
      <Tile key={name} label={name} Icon={applianceIcon(name)} onClick={() => onPick("appliance", { brand: name })} />
    ));
  } else {
    const group = GROUPS[activeGroup];
    title = `What type of ${group.label.toLowerCase()} system is this?`;
    tiles = group.categories.map((key) => {
      if (GROUPS[key]) {
        return <Tile key={key} label={GROUPS[key].label} Icon={CATEGORY_META[key].icon} nested onClick={() => setGroupStack((gs) => [...gs, key])} />;
      }
      const meta = CATEGORY_META[key];
      return <Tile key={key} label={meta.label} hint={meta.hint} Icon={meta.icon} onClick={() => onPick(key)} />;
    });
  }

  return (
    <div>
      <button onClick={back} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Back
      </button>
      <div className="text-[19px] font-semibold text-stone-900 mb-4">{title}</div>
      <div className="flex flex-col gap-2">{tiles}</div>
    </div>
  );
}
