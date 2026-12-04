-- ============================================================================
-- 01 · FOUNDATION
-- Extensions, the private schema, enum types and generic trigger helpers.
-- ============================================================================

-- btree_gist lets exclusion constraints combine "same employee" (=) with
-- "overlapping time range" (&&). It is what makes double-booking impossible
-- at the database level instead of relying on the UI to check.
create extension if not exists btree_gist;

-- The private schema holds security helpers. It is NOT exposed through the
-- Supabase REST API, so clients can never call these functions directly.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Enums: every status and category is a real type, never free text.
-- ----------------------------------------------------------------------------
create type public.app_role       as enum ('employee', 'manager', 'admin');
create type public.absence_type   as enum ('vacation', 'sick', 'unpaid_vacation', 'unpaid_absence');
create type public.request_status as enum ('pending', 'approved', 'rejected', 'cancelled');
create type public.log_status     as enum ('open', 'submitted', 'approved', 'rejected');
create type public.log_source     as enum ('clock', 'manual');
create type public.shift_status   as enum ('draft', 'published', 'cancelled');
create type public.contract_type  as enum ('full_time', 'part_time', 'mini_job', 'temporary', 'working_student');
create type public.payroll_type   as enum ('monthly', 'hourly');
create type public.document_type  as enum ('contract', 'sick_note', 'certificate', 'identification', 'other');

-- ----------------------------------------------------------------------------
-- Generic helpers
-- ----------------------------------------------------------------------------

-- Keeps updated_at honest on every table that has one.
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- True when the statement comes from a browser session (the API roles).
-- Server-side code (security definer functions, service_role, migrations)
-- runs as a different role and is allowed to touch protected columns.
-- Deliberately SECURITY INVOKER: it must see the caller's role, not the owner's.
create function private.is_client_request()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('authenticated', 'anon');
$$;

grant execute on function private.is_client_request() to authenticated;
