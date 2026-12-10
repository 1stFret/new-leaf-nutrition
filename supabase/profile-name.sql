-- New Leaf Nutrition — first names for the greeting
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- Until now a new profile's display_name defaulted to the front of the email address.
-- This clears those defaults so the app asks each member for a first name once,
-- and stops creating them for new accounts.

-- 1. Clear the old email-based defaults (only where the name was never changed).
update public.profiles p
set display_name = null
from auth.users u
where u.id = p.id
  and p.display_name = split_part(u.email, '@', 1);

-- 2. Keep names short.
alter table public.profiles drop constraint if exists profiles_display_name_length;
alter table public.profiles
  add constraint profiles_display_name_length
  check (display_name is null or char_length(display_name) between 1 and 40);

-- 3. New accounts start with no name; the app asks on first sign-in.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
