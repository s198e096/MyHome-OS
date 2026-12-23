-- Free-form notes for a task, separate from its title (see
-- mobile/src/lib/constants.js TASK_TITLE_MAX_LENGTH) - only shown and
-- edited from the task's own details screen, never in a task list.
--
-- Run this once in the Supabase SQL Editor.
alter table public.tasks add column if not exists notes text;
