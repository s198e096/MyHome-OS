# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Homeowners managing their own home: tracking the systems and appliances in it (HVAC, plumbing, electrical, roof, security, major appliances, structure), scheduling and completing maintenance tasks, logging costs, storing warranties/manuals/documents, tracking furniture, running an energy audit, and pulling reports (home-sale, insurance) built from that record.

Used on two surfaces today: a mature native mobile app (iOS/Android via Expo, in `mobile/`) that is the primary day-to-day surface, and a web app (`src/`, this project root) that currently just stretches the mobile layout onto a desktop browser. Confirmed: the web redesign targets the same homeowner audience as mobile, on a bigger screen — not a broader or different audience (e.g. not landlords/multi-property managers, not home-service professionals).

## Product Purpose

MyHouse OS keeps a running, structured record of a home's systems, upkeep, costs, and documents, and uses that record to answer questions, catch issues, and produce reports a homeowner would otherwise hand-assemble (for insurance or a home sale). Success means the home's operating history is captured as it happens rather than reconstructed later, and is actually useful at the moments that matter: something breaks, insurance is due, the house is being sold.

## Positioning

Confirmed: AI-assisted home intelligence. AI auto-fills records from photos and receipts, answers questions about the house through a chat assistant, and proactively tracks warranty and maintenance status — the home's record maintains itself rather than requiring the manual upkeep of a checklist app. This is the mechanism a generic home-maintenance checklist app can't truthfully copy.

## Operating Context

Two platforms, one backend (Supabase): a mature native mobile app (Expo/React Native, iOS + Android — onboarding, tutorials, push notifications, camera capture for scanning labels and receipts) and a web app (Vite/React) presently a stretched mobile layout, about to receive a desktop-first redesign.

Stripe-based subscription billing: a free tier (limits observed in code: 10 systems, 10 AI chat questions per rolling 24h, 10 AI auto-fills total) and a paid plan that lifts those limits.

Use happens in two different physical contexts: phone in hand near the thing being tracked (mobile), and at a desk doing deliberate, bigger-picture work — planning, reviewing systems/costs, preparing reports (web's intended context, and what the redesign should serve well).

## Capabilities and Constraints

- **Confirmed functionality:** home systems/appliances catalog by category (HVAC, plumbing, electrical, roof, security/safety, appliances, structure, etc.), maintenance tasks with reminders and a calendar, a cost/expense ledger, document storage (warranties, manuals, linked to systems), furniture inventory, an energy audit, auto-generated reports (home-sale, insurance), an AI chat assistant, AI auto-fill from photos, and account/plan management via Stripe.
- **Platform split (durable constraint):** mobile (`mobile/`) is mature and out of scope for redesign — its current design and functionality must be preserved exactly. Web (`src/`, this project root) is getting a new desktop-first, premium SaaS design direction. The current web UI (a centered ~400px mobile-card layout — see `.app-shell` in `src/styles/index.css`) is **not** the target design and must not be treated as a baseline to refine; it is evidence of the problem the redesign fixes, not a direction to extend.
- **Constraint:** design work must not modify application code (components, business logic, data access) — this round of work is visual/presentation only.
- **Constraint:** mobile and web must remain clearly separate design systems going forward, so that future web design changes cannot unintentionally bleed into mobile. The two already have independent component trees and stylesheets (`src/` vs `mobile/`); this separation is to be preserved and made explicit in documentation, not newly built.
- **Terminology:** "systems" = home equipment/appliances/structural elements being tracked; "tasks" = maintenance to-dos; "costs" = expense ledger; "docs" = stored documents/warranties.
- **Explicitly undecided / ruled out:** multi-home or landlord support and professional-facing (contractor/agent/insurer) views are not in scope — confirmed the web redesign keeps the same single-homeowner audience as mobile.

## Brand Commitments

Confirmed binding for the web redesign too: the name **MyHouse OS**, and the existing core palette — deep green primary `#16240F`, hero greens `#D3ECBC` / `#BEE1A5`, chartreuse accent `#F3EA6B`, light sage/cream background `#F5F8F0` (all currently defined in `mobile/tailwind.config.js` and mirrored in `src/lib/constants.js`). The new web direction should read as premium and desktop-native while still unmistakably being MyHouse OS.

Iconography is `lucide-react` on both platforms. No custom webfont is loaded on either platform today (system sans-serif stack) — typography is open for the web redesign to establish.

## Evidence on Hand

No README, case studies, press, or testimonials found in the repo. A real production data model exists (e.g. plan gating at `supabase/migrations/0031_plan_gating.sql`) but no sample content was reviewed for this document. State of absence, not fabrication: pricing copy, testimonials, and benchmarks are not established facts and should not be invented in later design work.

## Product Principles

1. **The record builds itself.** Capture at the moment of use (photo, receipt, scan) rather than asking homeowners to type things in later.
2. **One record, two surfaces.** Mobile is for in-the-moment capture near the thing being tracked; web is for deliberate, bigger-picture work (planning, review, reports). Each surface should fit how it's actually used rather than mirror the other.
3. **The record pays off later.** Every system, cost, and document logged exists to make a future moment (a claim, a sale, a breakdown) easier — completeness and trustworthiness matter more than feature breadth.
4. **AI reduces effort, not control.** Auto-fill and chat shortcut data entry and answer questions; they never hide or override what the homeowner actually owns.
