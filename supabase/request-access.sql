-- New Leaf Nutrition — access requests
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Run phase2-auth.sql FIRST (this uses its is_admin() function).
--
-- What this creates:
--   * public.access_requests: name, email and who-they-are for people asking to join
--   * Anyone (even signed out) can ADD a request. Nobody but admins can read, change or delete them.
--   * Spam limits: one request per email address, length caps, and at most 200 pending at once.
-- Holds names and emails of applicants only. No patient data and no secrets.

create table if not exists public.access_requests (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 100),
  email      text not null check (char_length(email) between 5 and 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
  role_type  text not null check (role_type in ('rd', 'student', 'other')),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now()
);

-- One request per email address, ignoring capitalization.
create unique index if not exists access_requests_email_unique on public.access_requests (lower(email));

alter table public.access_requests enable row level security;

-- Stop a flood: refuse new requests once 200 are waiting for review.
create or replace function public.enforce_request_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.access_requests where status = 'pending') >= 200 then
    raise exception 'Too many pending requests';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_request_cap() from public, anon, authenticated;

drop trigger if exists access_requests_cap on public.access_requests;
create trigger access_requests_cap
  before insert on public.access_requests
  for each row execute function public.enforce_request_cap();

-- Policies
drop policy if exists "requests: anyone can add"  on public.access_requests;
drop policy if exists "requests: admins read"     on public.access_requests;
drop policy if exists "requests: admins update"   on public.access_requests;
drop policy if exists "requests: admins delete"   on public.access_requests;

create policy "requests: anyone can add"
  on public.access_requests for insert to anon, authenticated
  with check (status = 'pending');

create policy "requests: admins read"
  on public.access_requests for select to authenticated
  using (public.is_admin());

create policy "requests: admins update"
  on public.access_requests for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "requests: admins delete"
  on public.access_requests for delete to authenticated
  using (public.is_admin());

-- Explicit permissions (automatic API grants are off on this project).
-- Visitors may only fill in name, email and type. They cannot set the status, and they cannot read anything back.
revoke all on public.access_requests from anon, authenticated;
grant insert (name, email, role_type) on public.access_requests to anon, authenticated;
grant select, delete on public.access_requests to authenticated;
grant update (status) on public.access_requests to authenticated;
