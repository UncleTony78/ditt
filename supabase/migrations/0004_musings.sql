-- DITT: Musings, a private notebook. Categories and notes, visible only to the owner.
-- Run once in Supabase → SQL Editor after 0003_layouts_sidebar.sql.

create table if not exists public.note_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid references public.note_categories (id) on delete set null,
  title       text not null default '' check (char_length(title) <= 300),
  body        text not null default '' check (char_length(body) <= 200000),
  -- The AI mind map for this note: { "label": "...", "children": [ ... ] }
  map         jsonb,
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists notes_category_idx on public.notes (category_id, updated_at desc);
create index if not exists notes_updated_idx on public.notes (updated_at desc);

create or replace function public.touch_note()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists notes_touch on public.notes;
create trigger notes_touch before update on public.notes
  for each row execute function public.touch_note();

-- Row-level security: the owner only. Nobody else can read, not even with the public key.
alter table public.note_categories enable row level security;
alter table public.notes enable row level security;

drop policy if exists "owner all categories" on public.note_categories;
create policy "owner all categories" on public.note_categories
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists "owner all notes" on public.notes;
create policy "owner all notes" on public.notes
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

revoke all on public.note_categories, public.notes from anon;
grant select, insert, update, delete on public.note_categories, public.notes to authenticated;

notify pgrst, 'reload schema';
