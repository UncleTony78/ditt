-- DITT: more post layouts, a sidebar of other posts, and paragraph spacing.
-- Run once in Supabase → SQL Editor after 0002_post_display.sql.

-- Layouts: top (classic), wide (wide cover), side (split), none (text only).
alter table public.posts drop constraint if exists posts_layout_check;
alter table public.posts
  add constraint posts_layout_check check (layout in ('top', 'wide', 'side', 'none'));

alter table public.posts
  add column if not exists sidebar text not null default 'right'
    check (sidebar in ('none', 'left', 'right')),
  add column if not exists spacing text not null default 'normal'
    check (spacing in ('tight', 'normal', 'airy'));

notify pgrst, 'reload schema';
