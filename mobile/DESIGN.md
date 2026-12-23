---
name: MyHouse OS — Mobile
description: The Greenhouse Ledger — the mature, preserved design system of the native mobile app.
colors:
  deep-moss: "#16240F"
  fresh-growth-top: "#D3ECBC"
  fresh-growth-bottom: "#BEE1A5"
  lichen-spark: "#F3EA6B"
  linen: "#F5F8F0"
  linen-border: "#E0E8D3"
  surface: "#FFFFFF"
  ink: "#1C1917"
  ink-muted: "#78716C"
  ink-faint: "#A8A29E"
  tint-warm-gray: "#9C978C"
  status-green: "#3B6D11"
  status-green-bg: "#EAF3DE"
  status-yellow: "#BA7517"
  status-yellow-bg: "#FAEEDA"
  status-red: "#A32D2D"
  status-red-bg: "#FCEBEB"
typography:
  stat:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "26px"
    fontWeight: 700
  title:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  body:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
  label:
    fontFamily: "system-ui, -apple-system, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 400
rounded:
  control: "8px"
  card: "16px"
  sheet: "24px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.deep-moss}"
    textColor: "#FFFFFF"
    rounded: "{rounded.control}"
    padding: "12px 16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
---

# Design System: MyHouse OS — Mobile

<!-- Captured from the shipped Expo/React Native app in `mobile/src` by `/impeccable document`. This system is MATURE and PRESERVED: it documents what already exists so it survives unchanged while the separate web app (see the root `DESIGN.md`) is redesigned. Do not use this file as a source of changes to apply — only as a record to protect. -->

## Overview

**Creative North Star: "The Greenhouse Ledger"**

A calm, cultivated world built from one deep green (Deep Moss) and one warm, cream-white (Linen) — the color pair of a well-tended plant and the paper it's noted on. The hero gradient (Fresh Growth) and the single bright accent (Lichen Spark) appear sparingly, like new leaf growth against soil: the palette otherwise stays quiet so data — numbers, dates, status — can carry the page.

Typography is small and dense by necessity (a notebook you carry, not a poster you hang): an 11px label sits above almost every field and stat, bodies run 13.5–15px, and only the handful of numbers that matter (an estimated home value, a stat tile) get pulled up to 18–26px bold. There is no display type and no custom font — this is a tool meant to disappear into the task, not a showcase.

Surfaces are flat. Cards, rows, and the tab bar sit directly on the Linen background with no shadow; the only lift in the system is a soft, consistent ambient shadow used wherever a surface floats temporarily above the page — action sheets, pickers, confirmation dialogs. That lift is not currently treated as a hard rule in this codebase (nearby flat cards and floating sheets use the same white/rounded-2xl styling, differing only in the shadow prop) — document it as the observed pattern, not a constraint to enforce if a future mobile change blurs it.

**Key Characteristics:**
- One deep green + one cream, used for structure; green text/fills carry meaning (primary actions, key numbers), not decoration.
- Small, dense, label-above-field type; no display face, no custom font.
- Flat by default; a single soft shadow recipe for floating sheets only.
- Rounded-lg (8px) controls, rounded-xl/2xl (12–16px) cards and sheets, rounded-full pills, avatars, and icon buttons.
- Status is a color pair (text + tint background), always muted/earthy, never a saturated alert red/green.

## Colors

A two-color core (Deep Moss on Linen) with one accent used sparingly, plus a muted, tonal status trio.

### Primary
- **Deep Moss** (`#16240F`): primary actions (filled buttons), active tab icon/label, key numeric values (stat tiles, "estimated home value"), links ("Forgot password?").
- **Lichen Spark** (`#F3EA6B`): the one bright accent; used sparingly (promo/callout moments), not for everyday UI.
- **Fresh Growth gradient** (`#D3ECBC` → `#BEE1A5`): hero/onboarding backgrounds only.

### Neutral
- **Linen** (`#F5F8F0`): app background — every screen sits on this, not white.
- **Linen Border** (`#E0E8D3`): the one border color — text input outlines, hairline dividers.
- **Surface White** (`#FFFFFF`): cards, rows, floating sheets — always a step lighter than the Linen page behind it.
- **Ink** (`#1C1917` / Tailwind `stone-900`): primary text.
- **Ink Muted** (`#78716C` / `stone-500`) and **Ink Faint** (`#A8A29E` / `stone-400`): secondary text, meta/timestamp text, empty-state copy.
- **Tint Warm Gray** (`#9C978C`): inactive tab bar icon/label only.

### Status
Each status is a text color paired with its own soft tint background — never plain red/green/yellow fills:
- **Green** text `#3B6D11` on tint `#EAF3DE` — success, on-track, completed.
- **Yellow** text `#BA7517` on tint `#FAEEDA` — due soon, needs attention.
- **Red** text `#A32D2D` on tint `#FCEBEB` — overdue, error, destructive.

### Named Rules
**The Linen Rule.** The page background is always Linen, never plain white — white is reserved for things that sit *on* the page (cards, rows, inputs, sheets), which is what gives this flat system its sense of layering without shadows.

## Typography

**Body/Label/Title/Stat font:** system default (`-apple-system` / Roboto via React Native's system font) — no custom typeface is loaded anywhere in the app.

### Hierarchy
- **Stat** (700, 18–26px): the handful of numbers meant to be read from across the room — home value, dashboard stat tiles.
- **Title** (700, 14–16px): section headers and item titles ("Upcoming tasks", a task's name).
- **Body** (400, 13–13.5px): standard row and paragraph text, form input text.
- **Label** (400, 11–12px): field labels (placed *above* the field, not inside it), meta text (system name under a task, counts, timestamps).

## Layout

Single-column, full-bleed mobile screens; no grid system. A bottom tab bar (`Home · Systems · Tasks · Costs · Docs · Account`, Lucide icons + 10px labels) is the primary navigation; two features (Furniture, Energy Audit) are deliberately kept off the tab bar and reached from within Home/Account instead. Content spacing runs on an 8/12/16px rhythm (`gap-2`, `p-4`, `px-3 py-2.5` are the recurring values); no larger container max-width exists because the app never needs to fit more than one phone-width column.

## Elevation & Depth

Flat by default. **Shadow Vocabulary:** one ambient recipe reused for every floating sheet — `shadowColor` near-black (`#000` or `#0A0F07`), `shadowOpacity` 0.15–0.22, `shadowRadius` 14–24, `shadowOffset {0, 6–10}`, `elevation` 5–12 (React Native's Android equivalent). Observed only on action sheets, selection/delete confirmation modals, and promo cards that float over content — not treated as an enforced rule, just the recipe currently in use wherever something needs to read as "above" the page.

## Shapes

- **8px (`rounded-lg`):** the default — buttons, text inputs, list rows.
- **12–16px (`rounded-xl`/`rounded-2xl`):** cards, sections, floating sheets.
- **24px (`rounded-3xl`):** the largest action-sheet container.
- **Full (`rounded-full`):** avatars, icon-only buttons, status dots, pills.
- Borders are always the single Linen Border color at 1px; no other border color appears in the app.

## Components

**Primary Button.** Full-width, Deep Moss fill, white 13.5px semibold label, `rounded-lg`, `py-3`. Press state is `active:opacity-60` (no hover — touch-only). Disabled drops fill opacity to 0.6 and shows "Please wait..." where applicable.

**Text Input.** White fill implied by surrounding card/page, 1px Linen Border outline, `rounded-lg`, `px-3 py-2.5`, 13.5px value text. An 11px Ink-Muted label sits above the field, not inside it as a placeholder-only pattern.

**Tab Bar.** Bottom-fixed, Lucide icons sized per-tab, Deep Moss when active / Tint Warm Gray when inactive, 10px label under the icon.

**Status Dot.** An 8px filled circle in one of the three status colors — the smallest unit of the status system, used inline next to a row.

**Avatar.** Circular (`rounded-full`); a user's photo, or Deep Moss fill with a white initial at ~37% of the avatar's size.

**Floating Sheet** (Action Menu, Select Modal, Delete/Leave confirmation). White, `rounded-2xl`/`rounded-3xl`, `p-4`, the ambient shadow from Elevation & Depth above. The closest thing this system has to a "signature component" — every confirmation, selection, and quick-action surface in the app uses this same white-sheet-on-cream-page pattern.

## Do's and Don'ts

### Do:
- **Do** put the app background on Linen (`#F5F8F0`), never plain white — white is for things sitting on top of the page.
- **Do** use Deep Moss for primary actions and the numbers that matter most; keep Lichen Spark rare.
- **Do** pair every status color with its own tint background rather than a bare color fill.
- **Do** label fields above the input, not as placeholder-only text.

### Don't:
- **Don't** introduce a second border color — Linen Border (`#E0E8D3`) is the only one in the system.
- **Don't** load a custom display typeface here — this system has none, by design (small, dense, utilitarian type).
- **Don't** change this file's described system to make mobile match the new web direction. Mobile is explicitly preserved; the web redesign lives in the root `DESIGN.md` and may diverge freely.
