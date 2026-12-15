-- House Designer: accounts, saved designs and the community gallery.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again (it only creates what is missing and replaces policies).
--
-- Security model: the browser talks to these tables directly with the
-- publishable key, so every table has row level security, and each role
-- only gets the grants it needs.

-- ── Admins (who can approve gallery submissions) ─────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "admins: see own row" on public.admins;
create policy "admins: see own row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- ── Saved designs (private to their owner) ────────────────────────────────
create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  data jsonb not null check (octet_length(data::text) < 1000000),
  thumbnail text check (thumbnail is null or octet_length(thumbnail) < 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists designs_owner_idx on public.designs (owner_id, updated_at desc);
alter table public.designs enable row level security;
revoke all on public.designs from anon, authenticated;
grant select, insert, update, delete on public.designs to authenticated;
drop policy if exists "designs: owner reads" on public.designs;
drop policy if exists "designs: owner inserts" on public.designs;
drop policy if exists "designs: owner updates" on public.designs;
drop policy if exists "designs: owner deletes" on public.designs;
create policy "designs: owner reads" on public.designs
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "designs: owner inserts" on public.designs
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "designs: owner updates" on public.designs
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "designs: owner deletes" on public.designs
  for delete to authenticated using (owner_id = (select auth.uid()));

-- ── Community gallery ─────────────────────────────────────────────────────
-- Submissions start as 'pending' and only show publicly once an admin
-- approves them. The design is copied in, so later edits to the owner's
-- saved design don't change what was approved.
create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 600),
  author_name text not null default '' check (char_length(author_name) <= 60),
  data jsonb not null check (octet_length(data::text) < 1000000),
  thumbnail text check (thumbnail is null or octet_length(thumbnail) < 100000),
  area_sqft integer,
  stories integer,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text not null default '' check (char_length(review_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists gallery_status_idx on public.gallery_items (status, created_at desc);
create index if not exists gallery_owner_idx on public.gallery_items (owner_id);
alter table public.gallery_items enable row level security;
revoke all on public.gallery_items from anon, authenticated;
grant select on public.gallery_items to anon;
grant select, insert, delete on public.gallery_items to authenticated;
-- Only these columns can be changed by an update (admins reviewing).
grant update (status, review_note, reviewed_at) on public.gallery_items to authenticated;

drop policy if exists "gallery: public sees approved" on public.gallery_items;
drop policy if exists "gallery: owner sees own" on public.gallery_items;
drop policy if exists "gallery: admin sees all" on public.gallery_items;
drop policy if exists "gallery: owner submits" on public.gallery_items;
drop policy if exists "gallery: admin reviews" on public.gallery_items;
drop policy if exists "gallery: owner or admin deletes" on public.gallery_items;

create policy "gallery: public sees approved" on public.gallery_items
  for select to anon, authenticated using (status = 'approved');
create policy "gallery: owner sees own" on public.gallery_items
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "gallery: admin sees all" on public.gallery_items
  for select to authenticated using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
-- Members submit as pending (the 5-at-a-time limit is the trigger below).
create policy "gallery: owner submits" on public.gallery_items
  for insert to authenticated with check (
    owner_id = (select auth.uid())
    and status = 'pending'
    and review_note = ''
    and reviewed_at is null
  );
create policy "gallery: admin reviews" on public.gallery_items
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "gallery: owner or admin deletes" on public.gallery_items
  for delete to authenticated using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
  );

-- At most 5 submissions per person waiting for review. A trigger, not a
-- policy: a policy that counts its own table recurses. The function lives in
-- a private schema the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.gallery_pending_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.gallery_items g
      where g.owner_id = new.owner_id and g.status = 'pending') >= 5 then
    raise exception 'You already have 5 designs waiting for review.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.gallery_pending_limit() from public, anon, authenticated;
drop trigger if exists gallery_pending_limit on public.gallery_items;
create trigger gallery_pending_limit
  before insert on public.gallery_items
  for each row execute function private.gallery_pending_limit();

-- ── Short share links ────────────────────────────────────────────────────
--
-- Anyone may add a link, no account needed, like the long links. Rows can
-- never be changed or deleted from the browser, and the id must be the
-- design's own fingerprint (the first 10 hex digits of the SHA-256 of the
-- stored data), so nobody can make a link show a different design. Each
-- design is capped at 20,000 characters (a typical one is about 2,000).

create table if not exists public.share_links (
  id         text primary key,
  data       text not null,
  created_at timestamptz not null default now(),
  constraint share_links_size check (length(data) between 1 and 20000),
  constraint share_links_id_is_fingerprint
    check (id = left(encode(sha256(convert_to(data, 'UTF8')), 'hex'), 10))
);
alter table public.share_links enable row level security;

revoke all on public.share_links from anon, authenticated;
grant select, insert on public.share_links to anon, authenticated;

drop policy if exists "share links: anyone reads" on public.share_links;
create policy "share links: anyone reads" on public.share_links
  for select to anon, authenticated using (true);
drop policy if exists "share links: anyone adds" on public.share_links;
create policy "share links: anyone adds" on public.share_links
  for insert to anon, authenticated with check (true);

-- ── Site prices and settings ─────────────────────────────────────────────

create table if not exists public.site_settings (
  id         smallint primary key default 1,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint site_settings_one_row check (id = 1),
  constraint site_settings_size check (pg_column_size(data) < 500000)
);
alter table public.site_settings enable row level security;

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;

drop policy if exists "site settings: anyone reads" on public.site_settings;
create policy "site settings: anyone reads" on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists "site settings: admins add" on public.site_settings;
create policy "site settings: admins add" on public.site_settings
  for insert to authenticated
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
drop policy if exists "site settings: admins change" on public.site_settings;
create policy "site settings: admins change" on public.site_settings
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- ── Make yourself an admin ───────────────────────────────────────────────
-- Sign in to the House Designer once, then run (with your email):
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'you@example.com'
--   on conflict do nothing;
