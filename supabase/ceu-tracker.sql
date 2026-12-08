-- New Leaf Nutrition — CEU tracker (private to each member)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- Creates two tables, each member's own cycle and their own CEU entries.
-- The access rules let every signed-in member read and change ONLY their own rows.
-- There are deliberately NO admin rules: the app never shows one member's CEUs to another.
-- (As project owner you can still browse any table in the Supabase dashboard.)
-- Holds no patient data. Entry titles must never contain patient information.

create table if not exists public.ceu_cycles (
  user_id               uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  credential            text not null default 'RD' check (credential in ('RD', 'DTR')),
  cycle_start           date not null,
  cycle_end             date not null,
  required_hours        numeric(6, 2) not null check (required_hours between 1 and 500),
  required_ethics_hours numeric(5, 2) not null check (required_ethics_hours between 0 and 500),
  check (cycle_end > cycle_start),
  check (required_ethics_hours <= required_hours)
);

create table if not exists public.ceu_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 150),
  provider     text not null check (char_length(provider) between 1 and 100),
  completed_on date not null,
  hours        numeric(5, 2) not null check (hours > 0 and hours <= 100),
  is_ethics    boolean not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists ceu_entries_user_date on public.ceu_entries (user_id, completed_on desc);

alter table public.ceu_cycles  enable row level security;
alter table public.ceu_entries enable row level security;

drop policy if exists "cycles: own rows"  on public.ceu_cycles;
drop policy if exists "entries: own rows" on public.ceu_entries;

create policy "cycles: own rows"
  on public.ceu_cycles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "entries: own rows"
  on public.ceu_entries for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Explicit permissions (automatic API grants are off on this project). Nothing for "anon".
-- Column lists mean nobody can set or change who owns a row; user_id fills in automatically.
revoke all on public.ceu_cycles, public.ceu_entries from anon, authenticated;

grant select, delete on public.ceu_cycles to authenticated;
grant insert (credential, cycle_start, cycle_end, required_hours, required_ethics_hours) on public.ceu_cycles to authenticated;
grant update (credential, cycle_start, cycle_end, required_hours, required_ethics_hours) on public.ceu_cycles to authenticated;

grant select, delete on public.ceu_entries to authenticated;
grant insert (title, provider, completed_on, hours, is_ethics) on public.ceu_entries to authenticated;
grant update (title, provider, completed_on, hours, is_ethics) on public.ceu_entries to authenticated;
