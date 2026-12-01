-- DITT schema
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Then follow README.md §Owner to register your account as the only writer.

-- ─────────────────────────────────────────────────────────────
-- Owner registry. Exactly the accounts listed here can write.
-- No API role can read or change this table; you edit it in the SQL editor.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.owners o where o.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Images (uploaded or generated). File bytes live in Storage bucket "media".
-- ─────────────────────────────────────────────────────────────
create table if not exists public.images (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (path ~ '^[a-z0-9/_.-]{1,200}$'),
  alt text not null default '' check (char_length(alt) <= 500),
  width int check (width is null or width between 1 and 10000),
  height int check (height is null or height between 1 and 10000),
  source text not null default 'upload' check (source in ('upload', 'generated')),
  prompt text check (prompt is null or char_length(prompt) <= 2000),
  model text check (model is null or char_length(model) <= 200),
  in_gallery boolean not null default false,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- Posts: written ("text") or image posts ("image").
-- ─────────────────────────────────────────────────────────────
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  kind text not null default 'text' check (kind in ('text', 'image')),
  title text not null check (char_length(title) between 1 and 300),
  dek text not null default '' check (char_length(dek) <= 600),
  body text not null default '' check (char_length(body) <= 200000),
  cover_image_id uuid references public.images (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_published_idx on public.posts (status, published_at desc);
create index if not exists images_gallery_idx on public.images (in_gallery, created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before insert or update on public.posts
for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Row-level security
-- Readers (anon) see only published posts and images that are public.
-- Only an owner can create, change or delete anything.
-- ─────────────────────────────────────────────────────────────
alter table public.posts enable row level security;
alter table public.images enable row level security;

drop policy if exists "posts: read published" on public.posts;
create policy "posts: read published" on public.posts
  for select to anon, authenticated
  using (status = 'published' or (select public.is_owner()));

drop policy if exists "posts: owner insert" on public.posts;
create policy "posts: owner insert" on public.posts
  for insert to authenticated with check ((select public.is_owner()));

drop policy if exists "posts: owner update" on public.posts;
create policy "posts: owner update" on public.posts
  for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

drop policy if exists "posts: owner delete" on public.posts;
create policy "posts: owner delete" on public.posts
  for delete to authenticated using ((select public.is_owner()));

drop policy if exists "images: read public" on public.images;
create policy "images: read public" on public.images
  for select to anon, authenticated
  using (
    in_gallery
    or (select public.is_owner())
    or exists (
      select 1 from public.posts p
      where p.cover_image_id = images.id and p.status = 'published'
    )
  );

drop policy if exists "images: owner insert" on public.images;
create policy "images: owner insert" on public.images
  for insert to authenticated with check ((select public.is_owner()));

drop policy if exists "images: owner update" on public.images;
create policy "images: owner update" on public.images
  for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

drop policy if exists "images: owner delete" on public.images;
create policy "images: owner delete" on public.images
  for delete to authenticated using ((select public.is_owner()));

-- Least privilege on table grants (RLS still applies on top).
revoke all on public.posts, public.images from anon;
grant select on public.posts, public.images to anon;
grant select, insert, update, delete on public.posts, public.images to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage: public-read bucket for images; only owners write.
-- 10 MB cap, images only.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media: owner insert" on storage.objects;
create policy "media: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (select public.is_owner()));

drop policy if exists "media: owner update" on storage.objects;
create policy "media: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (select public.is_owner()));

drop policy if exists "media: owner delete" on storage.objects;
create policy "media: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (select public.is_owner()));
