-- Optional screenshots/photos attached to a bug report or feedback
-- submission (public URLs from the photos bucket).
alter table public.support_messages
  add column if not exists photo_urls text[] not null default '{}';
