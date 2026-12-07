-- New Leaf Nutrition — Phase 2: accounts and roles
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again (it is written to be repeatable).
--
-- What this creates:
--   * public.profiles: one row per account, with a role ('admin' or 'dietitian')
--   * Row Level Security: each person can read only their own row; admins can read all
--   * Members can change their own display_name only. Roles are changed by you in
--     the SQL Editor, never from the app.
--   * A trigger that creates a profile automatically when you add a user.
-- Contains NO patient data and no secrets.

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  role         text not null default 'dietitian' check (role in ('admin', 'dietitian')),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Admin check used by policies now and by shared tables later.
-- SECURITY DEFINER lets it read profiles without recursing through the policies.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Policies
drop policy if exists "profiles: read own"        on public.profiles;
drop policy if exists "profiles: admins read all" on public.profiles;
drop policy if exists "profiles: update own"      on public.profiles;
drop policy if exists "profiles: admins update"   on public.profiles;

create policy "profiles: read own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: admins read all"
  on public.profiles for select to authenticated
  using (public.is_admin());

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles: admins update"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Explicit permissions (automatic API grants are switched off on this project).
-- Not granted to "anon": signed-out visitors can see nothing.
-- UPDATE is limited to the display_name column, so nobody can promote themselves.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Create a profile whenever an account is added. The role is ALWAYS 'dietitian'
-- here; it is never taken from anything a user can supply.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: profiles for any accounts that already exist.
insert into public.profiles (id, display_name)
select id, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- MAKE YOURSELF ADMIN (run separately, after you have created your account):
--   update public.profiles
--   set role = 'admin'
--   where id = (select id from auth.users where email = 'YOUR-EMAIL@example.com');
-- ---------------------------------------------------------------------------
