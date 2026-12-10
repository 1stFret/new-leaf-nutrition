-- Lets the approve-request Edge Function read and update what it needs.
-- This project has automatic API grants OFF, so the function's service role needs explicit
-- permission on each table. Minimal on purpose. Safe to run more than once.

grant select on public.profiles to service_role;
grant update (display_name) on public.profiles to service_role;

grant select on public.access_requests to service_role;
grant update (status) on public.access_requests to service_role;
