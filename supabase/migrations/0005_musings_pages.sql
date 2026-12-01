-- DITT: Musings becomes pages inside pages.
-- Run once in Supabase → SQL Editor after 0004_musings.sql.
-- Every category becomes a top-level page, and its notes become that page's sub-pages.
-- Nothing is deleted.

alter table public.notes
  add column if not exists parent_id uuid references public.notes (id) on delete cascade,
  add column if not exists position double precision not null default 0,
  add column if not exists from_category uuid;

create index if not exists notes_parent_idx on public.notes (parent_id, position);

-- Moving notes shouldn't change their "edited" dates.
alter table public.notes disable trigger notes_touch;

-- 1. One page per category (skipped if this migration already ran).
insert into public.notes (title, body, position, created_at, from_category)
select c.name, '', c.position, c.created_at, c.id
from public.note_categories c
where not exists (select 1 from public.notes n where n.from_category = c.id);

-- 2. Notes in a category move under that category's page.
update public.notes n
set parent_id = p.id
from public.notes p
where p.from_category = n.category_id
  and n.parent_id is null
  and n.from_category is null;

-- 3. Give siblings a stable order, newest first, as the sidebar showed them before.
with ordered as (
  select id, row_number() over (partition by parent_id order by updated_at desc) as rn
  from public.notes
)
update public.notes n set position = o.rn from ordered o where o.id = n.id and n.position = 0;

alter table public.notes enable trigger notes_touch;

notify pgrst, 'reload schema';
