-- Site prices and settings: one shared copy that every visitor's estimate
-- uses. Admins edit it on the admin page and press Publish. Run once in SQL
-- Editor (also part of setup.sql). Safe to run again.
--
-- Everyone can read it (the estimate runs in the visitor's browser, so it
-- needs the prices); only admins can write it.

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
