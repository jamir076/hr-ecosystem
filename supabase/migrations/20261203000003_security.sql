-- ============================================================================
-- 03 · SECURITY: helpers, table privileges, Row Level Security
--
-- The three questions every policy asks:
--   1. Is this my own row?                    → user_id = private.active_uid()
--   2. Am I an admin?                         → private.is_admin()
--   3. Am I the manager of this person's store? → private.manages(user_id)
--
-- A deactivated user (profiles.is_active = false) gets role NULL, which makes
-- every one of these checks fail: deactivation cuts access immediately.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER so they can read user_roles/profiles without
-- triggering those tables' own policies (which would recurse forever).
-- search_path = '' blocks search-path hijacking; every name is qualified.
-- ----------------------------------------------------------------------------
create function private.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select r.role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = auth.uid() and p.is_active;
$$;

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false);
$$;

create function private.current_department()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select department_id from public.profiles where id = auth.uid() and is_active;
$$;

-- True when the caller is a manager and `target` works in the caller's store.
-- The department can only be changed by admins (see guard triggers), so a
-- manager cannot move themselves into another store to read its data.
create function private.manages(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.current_app_role() = 'manager'
     and exists (
       select 1 from public.profiles t
       where t.id = target
         and t.department_id is not null
         and t.department_id = private.current_department()
     );
$$;

-- The caller's id, but only while their account is active. Policies compare
-- against this instead of auth.uid(), so deactivation also locks people out
-- of their own rows.
create function private.active_uid()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select auth.uid() where private.current_app_role() is not null;
$$;

-- Self, admin, or the person's store manager.
create function private.can_view_person(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(target = private.active_uid(), false)
      or private.is_admin()
      or coalesce(private.manages(target), false);
$$;

revoke all on function private.current_app_role(), private.is_admin(), private.current_department(),
                       private.manages(uuid), private.active_uid(), private.can_view_person(uuid) from public;
grant execute on function private.current_app_role(), private.is_admin(), private.current_department(),
                          private.manages(uuid), private.active_uid(), private.can_view_person(uuid) to authenticated, service_role;

-- What the app calls after login to decide which dashboard to show.
-- The UI uses it for navigation only; the real enforcement is RLS below.
create function public.my_role()
returns public.app_role
language sql stable security invoker set search_path = ''
as $$
  select private.current_app_role();
$$;

-- ----------------------------------------------------------------------------
-- Table privileges (defence in depth: RLS is the second lock, not the only one)
-- Anonymous visitors get nothing. Logged-in users get only the verbs each
-- table actually needs; everything else is unavailable even before RLS runs.
-- ----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;

grant select                         on public.departments       to authenticated;
grant insert, update, delete         on public.departments       to authenticated;
grant select, insert, update, delete on public.public_holidays   to authenticated;
grant select, insert, update, delete on public.system_settings   to authenticated;
grant select, update                 on public.profiles          to authenticated;
grant select, update                 on public.user_roles        to authenticated;
grant select, update                 on public.employee_personal to authenticated;
grant select, update                 on public.employee_payroll  to authenticated;
grant select, update                 on public.employee_bank     to authenticated;
grant select, insert, update, delete on public.work_logs         to authenticated;
grant select, insert, update         on public.absences          to authenticated;
grant select, insert, update         on public.absence_balances  to authenticated;
grant select, insert, update, delete on public.shifts            to authenticated;
grant select, insert, delete         on public.documents         to authenticated;
grant select, update, delete         on public.notifications     to authenticated;
grant select                         on public.audit_logs        to authenticated;

grant execute on function public.my_role() to authenticated;

-- ----------------------------------------------------------------------------
-- Enable RLS on every table.
-- ----------------------------------------------------------------------------
alter table public.departments       enable row level security;
alter table public.public_holidays   enable row level security;
alter table public.system_settings   enable row level security;
alter table public.profiles          enable row level security;
alter table public.user_roles        enable row level security;
alter table public.employee_personal enable row level security;
alter table public.employee_payroll  enable row level security;
alter table public.employee_bank     enable row level security;
alter table public.work_logs         enable row level security;
alter table public.absences          enable row level security;
alter table public.absence_balances  enable row level security;
alter table public.shifts            enable row level security;
alter table public.documents         enable row level security;
alter table public.notifications     enable row level security;
alter table public.audit_logs        enable row level security;

-- ----------------------------------------------------------------------------
-- Organisation
-- ----------------------------------------------------------------------------
create policy "Everyone signed in can see stores" on public.departments
  for select to authenticated using (true);
create policy "Admins manage stores" on public.departments
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Everyone signed in can see holidays" on public.public_holidays
  for select to authenticated using (true);
create policy "Admins manage holidays" on public.public_holidays
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Public settings are readable, admins read all" on public.system_settings
  for select to authenticated using (is_public or (select private.is_admin()));
create policy "Admins manage settings" on public.system_settings
  for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- People
-- ----------------------------------------------------------------------------
create policy "See own profile, team, or everyone as admin" on public.profiles
  for select to authenticated using (private.can_view_person(id));
-- Which columns a non-admin may change is enforced by private.guard_profiles().
create policy "Edit own profile, or any as admin" on public.profiles
  for update to authenticated
  using      (id = (select private.active_uid()) or (select private.is_admin()))
  with check (id = (select private.active_uid()) or (select private.is_admin()));

create policy "See own role, team roles, or all as admin" on public.user_roles
  for select to authenticated using (private.can_view_person(user_id));
create policy "Only admins change roles" on public.user_roles
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Personal + emergency data: never visible to managers.
create policy "Personal data: self or admin" on public.employee_personal
  for select to authenticated using (user_id = (select private.active_uid()) or (select private.is_admin()));
create policy "Personal data: self or admin edit" on public.employee_personal
  for update to authenticated
  using      (user_id = (select private.active_uid()) or (select private.is_admin()))
  with check (user_id = (select private.active_uid()) or (select private.is_admin()));

-- Payroll: employees can read their own, only admins can change it.
create policy "Payroll: self or admin can read" on public.employee_payroll
  for select to authenticated using (user_id = (select private.active_uid()) or (select private.is_admin()));
create policy "Payroll: admins edit" on public.employee_payroll
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Bank: self or admin" on public.employee_bank
  for select to authenticated using (user_id = (select private.active_uid()) or (select private.is_admin()));
create policy "Bank: self or admin edit" on public.employee_bank
  for update to authenticated
  using      (user_id = (select private.active_uid()) or (select private.is_admin()))
  with check (user_id = (select private.active_uid()) or (select private.is_admin()));

-- ----------------------------------------------------------------------------
-- Time tracking
-- Approval is never a plain UPDATE: it goes through public.review_work_log(),
-- and the guard trigger rejects any status change sent from the browser.
-- ----------------------------------------------------------------------------
create policy "See own, team, or all time entries" on public.work_logs
  for select to authenticated using (private.can_view_person(user_id));

create policy "Log own manual entries" on public.work_logs
  for insert to authenticated
  with check (user_id = (select private.active_uid()));

-- Owners may fix an entry until it is approved; approved entries are locked.
create policy "Correct own entries before approval" on public.work_logs
  for update to authenticated
  using      (user_id = (select private.active_uid()) and status in ('submitted', 'rejected'))
  with check (user_id = (select private.active_uid()) and status = 'submitted');

-- Managers may adjust a team member's submitted entry (never their own).
create policy "Managers adjust team entries before approval" on public.work_logs
  for update to authenticated
  using      (user_id <> (select private.active_uid()) and status = 'submitted'
              and ((select private.is_admin()) or private.manages(user_id)))
  with check (user_id <> (select private.active_uid()) and status = 'submitted'
              and ((select private.is_admin()) or private.manages(user_id)));

create policy "Delete own entries before approval" on public.work_logs
  for delete to authenticated
  using (user_id = (select private.active_uid()) and status in ('open', 'submitted', 'rejected'));

-- ----------------------------------------------------------------------------
-- Absences (decisions go through public.review_absence / cancel_absence)
-- ----------------------------------------------------------------------------
create policy "See own, team, or all absences" on public.absences
  for select to authenticated using (private.can_view_person(user_id));

create policy "Request own absences" on public.absences
  for insert to authenticated
  with check (user_id = (select private.active_uid()));

create policy "Edit own pending requests" on public.absences
  for update to authenticated
  using      (user_id = (select private.active_uid()) and status = 'pending')
  with check (user_id = (select private.active_uid()) and status = 'pending');

create policy "See own, team, or all balances" on public.absence_balances
  for select to authenticated using (private.can_view_person(user_id));
-- Admins set the yearly entitlement; "used" counters are server-maintained.
create policy "Admins set entitlements" on public.absence_balances
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins edit entitlements" on public.absence_balances
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- Rosters
-- Employees never see drafts. Managers plan only inside their own store,
-- and only for people who work there.
-- ----------------------------------------------------------------------------
create policy "See own published shifts, team, or all" on public.shifts
  for select to authenticated
  using ((user_id = (select private.active_uid()) and status <> 'draft')
         or (select private.is_admin())
         or private.manages(user_id));

create policy "Plan shifts in own store" on public.shifts
  for insert to authenticated
  with check ((select private.is_admin())
              or (private.manages(user_id) and department_id = (select private.current_department())));

create policy "Change shifts in own store" on public.shifts
  for update to authenticated
  using      ((select private.is_admin())
              or (private.manages(user_id) and department_id = (select private.current_department())))
  with check ((select private.is_admin())
              or (private.manages(user_id) and department_id = (select private.current_department())));

create policy "Remove shifts in own store" on public.shifts
  for delete to authenticated
  using ((select private.is_admin())
         or (private.manages(user_id) and department_id = (select private.current_department())));

-- ----------------------------------------------------------------------------
-- Documents: owner and admins only. Managers are deliberately excluded:
-- sick notes are health data, and the absence record already tells the
-- manager everything they need for planning.
-- ----------------------------------------------------------------------------
create policy "Documents: self or admin" on public.documents
  for select to authenticated using (user_id = (select private.active_uid()) or (select private.is_admin()));
create policy "Upload own documents, admins upload for anyone" on public.documents
  for insert to authenticated
  with check (user_id = (select private.active_uid()) or (select private.is_admin()));
create policy "Admins delete documents" on public.documents
  for delete to authenticated using ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- Inbox: strictly personal. Notifications are created by server functions.
-- ----------------------------------------------------------------------------
create policy "Read own notifications" on public.notifications
  for select to authenticated using (user_id = (select private.active_uid()));
create policy "Mark own notifications read" on public.notifications
  for update to authenticated
  using (user_id = (select private.active_uid())) with check (user_id = (select private.active_uid()));
create policy "Delete own notifications" on public.notifications
  for delete to authenticated using (user_id = (select private.active_uid()));

-- ----------------------------------------------------------------------------
-- Audit: admins read. Nobody writes, edits or deletes from the browser.
-- ----------------------------------------------------------------------------
create policy "Admins read the audit trail" on public.audit_logs
  for select to authenticated using ((select private.is_admin()));
