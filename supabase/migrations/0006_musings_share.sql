-- DITT: share a Musings page with a private link.
-- Run once in Supabase → SQL Editor after 0005_musings_pages.sql.
--
-- Notes stay owner-only. A shared page is readable only through shared_note(token),
-- which returns that one page's title and text, and only while its link is switched on.

alter table public.notes
  add column if not exists share_token text unique,
  add column if not exists shared_at timestamptz;

create or replace function public.shared_note(token text)
returns table (title text, body text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select n.title, n.body, n.updated_at
  from public.notes n
  where token is not null
    and char_length(token) >= 24
    and n.share_token = token;
$$;

revoke all on function public.shared_note(text) from public;
grant execute on function public.shared_note(text) to anon, authenticated;

notify pgrst, 'reload schema';
