import { Home, Wrench, CalendarCheck, Banknote, FileText, User } from "lucide-react";
import { PRIMARY } from "../lib/constants.js";

const TABS = [
  { id: "home", label: "Home", icon: Home },
  { id: "systems", label: "Systems", icon: Wrench },
  { id: "tasks", label: "Tasks", icon: CalendarCheck },
  { id: "costs", label: "Costs", icon: Banknote },
  { id: "docs", label: "Docs", icon: FileText },
  { id: "account", label: "Account", icon: User },
];

// The desktop web shell's primary nav: a binder spine. The active tab is
// "pulled forward" out of the rail (offset + notch) the way a physical tab
// divider sits proud of the page behind it — this is the surface's signature
// move, and every card on the page echoes it with a tab-chip of its own.
export default function WebNavRail({ active, onChange }) {
  return (
    <nav className="web-rail" style={{ background: PRIMARY }}>
      <div className="web-rail-brand">MyHouse OS</div>
      <div className="web-rail-tabs">
        {TABS.map((t) => {
          const Icon = t.icon;
          const isActive = active === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onChange(t.id)}
              className={`web-rail-tab${isActive ? " web-rail-tab-active" : ""}`}
            >
              <span className="web-rail-chip" />
              <Icon size={17} strokeWidth={isActive ? 2.2 : 1.7} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
