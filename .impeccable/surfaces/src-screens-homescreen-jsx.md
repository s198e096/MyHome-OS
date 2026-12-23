---
version: 1
slug: "src-screens-homescreen-jsx"
primary_target: "src/screens/HomeScreen.jsx"
related_targets: []
---

# Surface Brief: Web — Home / Dashboard

**Scope:** Flagship screen for the desktop-first web redesign; the reference the remaining web screens follow afterward, one at a time.
**Mode:** Operate.
**Audience:** Same homeowner as mobile, in the desk/review context (deliberate planning session, not phone-in-hand).
**Job:** See the home's current state at a glance and get to the right section — systems needing attention, tasks due, recent costs, reports.
**Proof:** Real product data shapes already in the app (systems, tasks, costs, estimated value) shown with specific realistic values, not placeholder tiles.
**Constraints:** Brand name and core palette (Deep Moss / Linen / Lichen Spark) are binding. Stack stays React + Vite + Tailwind. Mobile app and all application logic/data are untouched.
**Open decisions (left for build/later screens):** exact sub-1440 breakpoint behavior; how the tab-edge motif extends to detail/form screens.

## Direction contract

**THESIS:** The Home Binder — every section is a tab in the house's own filed record, and every card remembers which tab it came from. Refuses the gray-sidebar-plus-stat-tiles SaaS default.

**OWN-WORLD:** Deep Moss (#16240F) owns the full-height tab rail; Linen (#F5F8F0) is the whole page ground, never white or gray; Lichen Spark (#F3EA6B) is the one signature accent, on the active tab and stamp marks only; white cards carry a 4-5px left edge colored to their home tab; the muted status trio (green/yellow/red on tint) carries state. System/workhorse sans throughout, scaled up for desktop density.

**STORY:** The visitor opens the dashboard and reads it instantly as "the filed record of my house" — trustworthy, already organized. Believes the AI did the filing (the stamp mark says so). Acts by reading the stamped summary, then clicking into whichever tab a flagged row points to.

**FIRST VIEWPORT:** 1440px desktop. Left rail 224px, Deep Moss, 6 tabs (Home active, pulled forward with a rounded left notch and a Lichen Spark tab-chip). Main area: a full-width white "property summary" cover card — address, filed-since date, estimated value right-aligned large, an "AI-filed" stamp top-right. Below it, a 3-column card grid (1.3fr/1fr/1fr): Upcoming & overdue tasks (yellow tab-edge), Systems needing attention (moss tab-edge), Recent costs (green tab-edge), each a ranked list of 2-4 real rows with a status pill. No single dominant CTA — the primary action is reading the summary and clicking a flagged row or tab.

**FORM:** Form 3 of 7 grounded candidates (Inspection Report, Blueprint Set, Warranty Binder ← chosen, Deed/Title Record, EnergyGuide Label, Permit Card, Seed Catalog Plate). seed: ef7e1f3ed5a5e045

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
