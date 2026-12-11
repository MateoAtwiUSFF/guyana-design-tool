-- Short share links: design.guyanaframe.com/s/<id> instead of the whole
-- design packed into the link. Run once in SQL Editor (also part of
-- setup.sql). Safe to run again.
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
