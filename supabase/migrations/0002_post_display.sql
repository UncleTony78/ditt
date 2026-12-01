-- DITT: per-post display settings.
-- Run once in Supabase → SQL Editor after 0001_ditt.sql.

alter table public.posts
  add column if not exists layout text not null default 'top'
    check (layout in ('top', 'side', 'none')),
  add column if not exists text_size text not null default 'm'
    check (text_size in ('s', 'm', 'l')),
  add column if not exists text_align text not null default 'justify'
    check (text_align in ('left', 'justify'));

-- Row-level security and grants on posts already cover these columns.
notify pgrst, 'reload schema';
