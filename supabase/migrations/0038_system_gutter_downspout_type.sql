-- Stores a "gutters" system's gutter and downspout profile, as two
-- separate fields - a gutter and its downspouts can be different
-- profiles/materials, so one "type" column (see 0033_system_type.sql)
-- isn't enough here. The key from GUTTER_TYPES/DOWNSPOUT_TYPES in
-- mobile/src/lib/constants.js is stored (e.g. "k_style"), not the display
-- label, same reasoning as 0033.
--
-- Run this once in the Supabase SQL Editor.
alter table public.systems add column if not exists gutter_type text;
alter table public.systems add column if not exists downspout_type text;
