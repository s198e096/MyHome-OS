-- Two plain details for systems that have no model or serial number to record:
-- a roof, a deck, a fence, the water supply pipes and so on are better
-- described by how they are doing and how big they are.
--
--   condition - "good", "fair", "poor" or "needs_replacing" (the key from
--               mobile/src/lib/system-fields.js, not the display label, so
--               relabeling one later doesn't orphan already-saved systems).
--   size      - free text whose meaning depends on the type of system:
--               "2,400 sq ft" for a roof, "120 ft" for gutters, "6" zones for
--               a sprinkler system, "200A" for an electrical panel.
--
-- The material or type of a system (what a deck is made of, what kind of
-- chimney it is) goes in the existing `system_type` column - see
-- 0033_system_type.sql.
--
-- Run this once in the Supabase SQL Editor.
alter table public.systems add column if not exists condition text;
alter table public.systems add column if not exists size text;
