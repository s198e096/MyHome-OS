# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

MyHouse OS tracks a home's systems, maintenance tasks, costs and documents. The repo holds several separately deployed pieces around one Supabase project:

- `mobile/` - the Expo / React Native app. This is the actively developed product. It has its own `package.json` and `node_modules`; read `mobile/AGENTS.md` before touching Expo APIs.
- `src/` - the older React + Vite web app (PWA, deployed on Vercel). Code comments call it unmaintained and it lacks many newer fields and features, so don't assume a mobile change needs porting. Its deployment still hosts `public/mcp-login.html`, the live MCP sign-in page.
- `supabase/` - SQL migrations and Deno edge functions: the backend for everything.
- `admin/token-dashboard.html` - standalone page opened directly in a browser; shows AI token use to accounts in `admin_users`.

## Commands

```bash
# Web (repo root)
npm run dev                  # port 5173, strict
npm run build

# Mobile (from mobile/)
npx expo start
npx expo lint                # app-data-context.js has a known set-state-in-effect error
npx expo install <package>   # never plain npm install for a new dependency

# Edge functions (repo root)
deno check supabase/functions/<name>/index.ts
supabase functions deploy <name> --no-verify-jwt   # except refresh-property-values, see Backend
```

There is no unit test suite. The app code is plain JavaScript with no `tsconfig.json`, so the `tsc --noEmit` step in `mobile/AGENTS.md` doesn't apply.

The only automated checks are the `ask-assistant` evals. They call the paid OpenAI API, so **never run them unless the user explicitly asks**. From `supabase/functions/ask-assistant/eval/`, with `OPENAI_API_KEY` in `eval/.env`:

```bash
deno run --allow-net --allow-env --allow-read --allow-write --env-file=.env run.ts --only=add-fridge   # one example (comma-separate for more)
```

`run-traceroot.ts` runs the same cases and reports to TraceRoot. They import the production `llm.ts` and `home-context.ts` and run tools against `fake-supabase.ts`, which must be extended if `tools.ts` starts using a new query-builder method or RPC.

Env vars: `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` (web), `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (mobile). Secrets needed by an edge function are listed in the comment at the top of its `index.ts`.

## Mobile architecture

- **Routes are thin wrappers.** Files in `src/app/` (Expo Router) read params, pull data and actions from context, and pass them as props to a component in `src/screens/`. UI goes in the screen, navigation in the route.
- **All home data lives in `src/lib/app-data-context.js`.** It loads everything once at sign-in, holds it in state, and exposes the mutations. A mutation writes through `db.js` and then updates local state itself, including mirroring database side effects such as `on delete cascade` / `set null`.
- **`src/lib/db.js` is the only data-access layer**, including edge function calls. It converts snake_case rows to camelCase objects with `rowToX` / `xToRow` pairs, so a new column has to be added to both.
- **Root `_layout.js`** nests Session > Chat > AppData providers and gates routes with `Stack.Protected`. Screens outside `(tabs)` (`ask`, `report-problem`) sit at the root because they need the providers without the tab bar. `(tabs)/_layout.js` shows onboarding until `profile.onboardingCompleted`.
- **System types are data-driven.** `constants.js` (`CATEGORY_META`) has the categories, `system-types.js` the types within them, and `system-fields.js` which fields each type shows. The form, detail page and "missing details" list all read `system-fields.js`. Some categories are only picker tiles or kept for old rows; see the comments there. The database stores keys, never display labels.
- **Dates** are `YYYY-MM-DD` strings compared at UTC midnight. Use `TODAY`, `CURRENT_YEAR`, `yearOf` and `daysUntil` from `forecast.js`; local-time `Date` getters are off by a day in US time zones.
- Styling is NativeWind on Tailwind 3 (the web app uses Tailwind 4). `metro.config.js` deliberately blocks module lookup outside `mobile/node_modules` to avoid a duplicate React.

## Backend

- **Migrations are run by hand** in the Supabase SQL Editor, not with `supabase db push`. Number prefixes are not unique (there are two each of 0038, 0039 and 0040). App code often tolerates a column or table that hasn't been migrated yet.
- **JWT verification is off at the gateway for nearly every function**, because it would reject CORS preflights. Each function must therefore authenticate its caller itself, usually with `auth.getUser(token)`. The exception is `refresh-property-values`: a pg_cron job calls it with the service role key and it has no check of its own, so deploy it **without** `--no-verify-jwt`.
- **Limits are enforced in the database**; the app's constants only drive wording. The Free plan's 10-active-system limit is a trigger, and AI use goes through the `claim_ai_use` RPC (chat: 100,000 tokens per rolling 24 hours; auto-fill: 10 in total). Billing columns on `profiles` can only be written by the service role, normally `stripe-webhook`.
- **Complete tasks through the `complete_task` RPC**, never by updating the row: it also schedules the next occurrence of a recurring task in the same transaction.
- User files are in the `photos` storage bucket, under a folder per user id.
- Supabase serves HTML from edge functions as plain text, so user-facing pages must be hosted elsewhere (hence `mcp-login.html`) or be redirects (`checkout-redirect`).

### AI and MCP

- `ask-assistant` is the in-app chat and uses OpenAI (`MODEL` in `llm.ts`). `scan-system-label` and `scan-warranty-docs` use Claude.
- `mcp-server` exposes similar tools to external AI apps. `mcp-oauth` is its OAuth server; the callback URLs it accepts are allowlisted in `mcp-oauth/redirect-uris.ts`.
- **The tool definitions are duplicated** in `ask-assistant/tools.ts` and `mcp-server/index.ts`, along with copies of the category, recurrence and document-type lists from the mobile app. Change them together; the category lists have already fallen well behind `CATEGORY_META`. One key difference: `ask-assistant` queries as the user, so RLS applies; `mcp-server` uses the service role, so every query must filter by `user_id` itself.

## Known issues

Found 2026-12-22. Remove an entry once it's fixed.

- **The AI tools are missing many system categories.** `VALID_SYSTEM_CATEGORIES` in `ask-assistant/tools.ts` and `mcp-server/index.ts` lacks 42 keys that are in `CATEGORY_META`, e.g. `pool`, `smoke_detector`, `sump_pump`, `electrical_panel`. A few are only picker tiles (`hvac`, `structure`, `garage`, `roof_ventilation`) and should stay out. `mcp-server` also accepts `chimney`, which `ask-assistant` doesn't.
- **`refresh-property-values` has no caller check in its code** and relies entirely on the gateway's JWT check. That check may also accept the app's public key, which would let outsiders trigger paid RentCast lookups (not tested). The fix would be to verify the service role key inside the function.
- **`npx expo lint` fails** in `mobile/` with one error: `react-hooks/set-state-in-effect` in `src/lib/app-data-context.js`, where the sign-out branch of the data-loading effect resets state.
- **The web build is unverified.** Root `node_modules` wasn't installed when this was written; run `npm install` in the repo root before `npm run build`.
