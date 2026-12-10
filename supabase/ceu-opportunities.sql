-- CEU opportunities: a shared list of links to upcoming continuing-education events.
-- PUBLIC LISTINGS ONLY (title, provider, date, hours, link). No member data, no patient data.
-- Run once in the Supabase SQL Editor. Safe to run twice.
--
-- Who can do what:
--   * Every signed-in member can READ listings that are not hidden.
--   * Only an admin can add a listing by hand, hide/unhide, delete, and switch a source on or off.
--   * The helper (the fetch-ceu-opportunities Edge Function) runs as the service role. It only
--     adds/updates listings and its own status row. It never touches member tables.
-- This project has automatic API grants OFF, so every grant below is explicit.

create table if not exists public.ceu_opportunities (
  id           uuid primary key default gen_random_uuid(),
  source       text not null default 'manual' check (source in ('manual', 'aspen')),
  title        text not null check (char_length(title) between 1 and 200),
  provider     text not null check (char_length(provider) between 1 and 100),
  url          text not null check (url ~ '^https://[^\s]+$' and char_length(url) <= 500),
  starts_on    date,
  ends_on      date,
  hours        numeric(5, 2) check (hours is null or (hours >= 0 and hours <= 200)),
  format       text not null default 'unknown' check (format in ('live', 'on-demand', 'course', 'series', 'unknown')),
  is_free      boolean,
  is_ethics    boolean not null default false,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint ceu_opportunities_url_unique unique (url),
  constraint ceu_opportunities_dates_ok check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

alter table public.ceu_opportunities enable row level security;

drop policy if exists "members read listed" on public.ceu_opportunities;
create policy "members read listed" on public.ceu_opportunities
  for select to authenticated using (hidden = false or public.is_admin());

drop policy if exists "admin adds by hand" on public.ceu_opportunities;
create policy "admin adds by hand" on public.ceu_opportunities
  for insert to authenticated with check (public.is_admin() and source = 'manual');

drop policy if exists "admin hides" on public.ceu_opportunities;
create policy "admin hides" on public.ceu_opportunities
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin removes" on public.ceu_opportunities;
create policy "admin removes" on public.ceu_opportunities
  for delete to authenticated using (public.is_admin());

revoke all on public.ceu_opportunities from anon, authenticated;
grant select on public.ceu_opportunities to authenticated;
grant insert (title, provider, url, starts_on, ends_on, hours, format, is_free, is_ethics) on public.ceu_opportunities to authenticated;
grant update (hidden) on public.ceu_opportunities to authenticated;
grant delete on public.ceu_opportunities to authenticated;

-- The helper (service role): add and refresh its own listings, and remove old ones.
grant select, delete on public.ceu_opportunities to service_role;
grant insert (source, title, provider, url, starts_on, ends_on, hours, format, last_seen_at) on public.ceu_opportunities to service_role;
grant update (source, title, provider, url, starts_on, ends_on, hours, format, last_seen_at) on public.ceu_opportunities to service_role;

-- ---------------------------------------------------------------------------
-- One row per automatic source: whether it is switched on, and how its last run went.
-- Every source starts OFF. The admin switches one on from the Opportunities page.
create table if not exists public.ceu_source_status (
  source      text primary key check (source in ('aspen')),
  enabled     boolean not null default false,
  last_run_at timestamptz,
  last_status text check (last_status in ('ok', 'no_items', 'error', 'blocked', 'disabled', 'skipped')),
  item_count  integer check (item_count is null or item_count >= 0),
  message     text check (message is null or char_length(message) <= 200)
);

alter table public.ceu_source_status enable row level security;

drop policy if exists "members read status" on public.ceu_source_status;
create policy "members read status" on public.ceu_source_status
  for select to authenticated using (true);

drop policy if exists "admin switches sources" on public.ceu_source_status;
create policy "admin switches sources" on public.ceu_source_status
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.ceu_source_status from anon, authenticated;
grant select on public.ceu_source_status to authenticated;
grant update (enabled) on public.ceu_source_status to authenticated;

grant select on public.ceu_source_status to service_role;
grant update (last_run_at, last_status, item_count, message) on public.ceu_source_status to service_role;

insert into public.ceu_source_status (source, enabled) values ('aspen', false) on conflict (source) do nothing;
