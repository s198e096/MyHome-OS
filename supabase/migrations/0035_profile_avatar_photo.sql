-- Replaces the "man"/"woman" emoji avatar options with a real photo:
-- avatar_type is now just "initials" (default) or "photo", and this holds
-- the uploaded photo's URL when it's "photo".
alter table public.profiles add column if not exists avatar_photo_url text;
