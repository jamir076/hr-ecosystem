-- ============================================================================
-- 04 · BUSINESS RULES
-- Everything that must stay true no matter which client talks to the API:
-- onboarding, protected columns, break rules, leave balances, approvals,
-- roster conflicts and notifications.
--
-- Pattern used throughout: browser requests run as the `authenticated` role.
-- Guard triggers check private.is_client_request() and refuse changes to
-- columns that only the server may set (status, reviewer, counters, ...).
-- The approved paths are the SECURITY DEFINER functions in this file.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Settings the functions below rely on
-- ----------------------------------------------------------------------------
insert into public.system_settings (key, value, description, is_public) values
  ('timezone',              '"Europe/Berlin"', 'Company timezone used for dates and rosters', true),
  ('default_vacation_days', '25',              'Yearly vacation entitlement for new employees', true),
  ('support_email',         '"support@example.com"', 'Shown in the in-app support dialog', true)
on conflict (key) do nothing;

create function private.company_tz()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((select value #>> '{}' from public.system_settings where key = 'timezone'), 'Europe/Berlin');
$$;

create function private.today()
returns date
language sql stable set search_path = ''
as $$
  select (now() at time zone private.company_tz())::date;
$$;

-- Mon–Fri, minus public holidays.
create function private.working_days(p_from date, p_to date)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from generate_series(p_from, p_to, interval '1 day') as d(day)
  where extract(isodow from d.day) < 6
    and not exists (select 1 from public.public_holidays h where h.holiday_date = d.day::date);
$$;

-- ----------------------------------------------------------------------------
-- Notifications (only server code creates them)
-- ----------------------------------------------------------------------------
create function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, p_title, p_body, p_link);
$$;

-- ----------------------------------------------------------------------------
-- Onboarding: every new auth user gets a profile, the lowest role and empty
-- data records. Role and store are NEVER taken from sign-up metadata, which
-- the person signing up controls. An admin assigns them afterwards.
-- ----------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
begin
  if length(v_name) < 2 then
    v_name := 'New employee';
  end if;

  insert into public.profiles (id, email, full_name) values (new.id, new.email, v_name);
  insert into public.user_roles (user_id) values (new.id);
  insert into public.employee_personal (user_id) values (new.id);
  insert into public.employee_payroll (user_id) values (new.id);
  insert into public.employee_bank (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Login e-mail is owned by Supabase Auth; the profile copy follows it.
create function private.sync_user_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_user_email();

-- ----------------------------------------------------------------------------
-- Guard: profiles
-- Employees edit their display details only. Store, job, contract and status
-- are admin-only — this is what stops a manager from moving into another
-- store to read that store's people.
-- ----------------------------------------------------------------------------
create function private.guard_profiles()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not private.is_client_request() then
    return new;
  end if;

  if new.id is distinct from old.id or new.email is distinct from old.email then
    raise exception 'The account ID and login e-mail cannot be changed here' using errcode = '42501';
  end if;

  if not private.is_admin() and (
       new.department_id is distinct from old.department_id
    or new.job_title     is distinct from old.job_title
    or new.contract_type is distinct from old.contract_type
    or new.weekly_hours  is distinct from old.weekly_hours
    or new.hired_on      is distinct from old.hired_on
    or new.contract_ends is distinct from old.contract_ends
    or new.is_active     is distinct from old.is_active
  ) then
    raise exception 'Only an admin can change employment details' using errcode = '42501';
  end if;

  if new.id = auth.uid() and old.is_active and not new.is_active then
    raise exception 'You cannot deactivate your own account' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger guard before update on public.profiles
  for each row execute function private.guard_profiles();

-- ----------------------------------------------------------------------------
-- Guard: roles — no self-promotion, no self-demotion, never zero admins.
-- ----------------------------------------------------------------------------
create function private.active_admin_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.role = 'admin' and p.is_active;
$$;

create function private.guard_user_roles()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'A role cannot be moved to another user' using errcode = '42501';
  end if;

  if private.is_client_request() and old.user_id = auth.uid() then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;

  if old.role = 'admin' and new.role <> 'admin' then
    -- Serialise concurrent demotions, so two can't both see "2 admins left".
    perform pg_advisory_xact_lock(hashtext('hr_ecosystem.last_admin'));
  end if;
  if old.role = 'admin' and new.role <> 'admin' and private.active_admin_count() <= 1 then
    raise exception 'The last active admin cannot be demoted' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger guard before update on public.user_roles
  for each row execute function private.guard_user_roles();

-- ----------------------------------------------------------------------------
-- Guard: work_logs
-- From the browser you can only create *manual, submitted* entries, and you
-- can never set a status. Editing a clocked entry turns it into a manual one,
-- so a manager always sees when punch times were changed by hand.
-- ----------------------------------------------------------------------------
create function private.guard_work_logs()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not private.is_client_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.user_id is distinct from private.active_uid() then
      raise exception 'You can only log your own time' using errcode = '42501';
    end if;
    new.source      := 'manual';
    new.status      := 'submitted';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_note := null;
    if new.clock_out is null then
      raise exception 'A manual entry needs an end time' using errcode = '22023';
    end if;
    if new.department_id is null then
      new.department_id := private.current_department();
    elsif not exists (select 1 from public.departments where id = new.department_id and is_active) then
      raise exception 'Choose an open store' using errcode = '22023';
    end if;
  else
    if new.user_id     is distinct from old.user_id
    or new.status      is distinct from old.status
    or new.source      is distinct from old.source
    or new.reviewed_by is distinct from old.reviewed_by
    or new.reviewed_at is distinct from old.reviewed_at
    or new.review_note is distinct from old.review_note then
      raise exception 'Status and review fields change only through the approval workflow' using errcode = '42501';
    end if;

    -- Fixing a rejected entry resubmits it.
    if old.status = 'rejected' then
      new.status      := 'submitted';
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    end if;

    if old.source = 'clock'
       and (new.clock_in is distinct from old.clock_in or new.clock_out is distinct from old.clock_out) then
      new.source := 'manual';
    end if;
  end if;

  if new.clock_out > now() + interval '5 minutes' then
    raise exception 'Time entries cannot end in the future' using errcode = '22023';
  end if;

  return new;
end;
$$;

-- German Working Hours Act (ArbZG §4): more than 6 h of work needs a 30 min
-- break, more than 9 h needs 45 min. If less was entered, the minimum is
-- deducted automatically. Runs for every source, client or server.
create function private.apply_statutory_break()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_worked interval;
begin
  if new.clock_out is not null then
    v_worked := (new.clock_out - new.clock_in) - make_interval(mins => new.break_minutes);
    new.break_minutes := greatest(
      new.break_minutes,
      case when v_worked > interval '9 hours' then 45
           when v_worked > interval '6 hours' then 30
           else 0 end
    );
  end if;
  return new;
end;
$$;

-- Triggers of the same timing fire in name order: guard → rules → touch.
create trigger guard before insert or update on public.work_logs
  for each row execute function private.guard_work_logs();
create trigger rules before insert or update on public.work_logs
  for each row execute function private.apply_statutory_break();

-- ----------------------------------------------------------------------------
-- Leave balances
-- ----------------------------------------------------------------------------
create function private.ensure_balance(p_user uuid, p_year integer)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.absence_balances (user_id, year, vacation_days_total)
  values (
    p_user, p_year,
    coalesce((select (value #>> '{}')::integer from public.system_settings where key = 'default_vacation_days'), 25)
  )
  on conflict (user_id, year) do nothing;
$$;

-- Days still free to request: entitlement − approved − other pending requests.
create function private.vacation_days_available(p_user uuid, p_year integer, p_exclude uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_left integer;
  v_pending integer;
begin
  -- Defence in depth: even if called directly, only answer about people the
  -- caller may see. (auth.uid() is null for trusted server-side callers.)
  if auth.uid() is not null and not private.can_view_person(p_user) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform private.ensure_balance(p_user, p_year);

  select vacation_days_total - vacation_days_used into v_left
  from public.absence_balances where user_id = p_user and year = p_year;

  select coalesce(sum(days), 0) into v_pending
  from public.absences
  where user_id = p_user and type = 'vacation' and status = 'pending'
    and extract(year from start_date) = p_year
    and id is distinct from p_exclude;

  return v_left - v_pending;
end;
$$;

create function private.guard_absence_balances()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not private.is_client_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.vacation_days_used := 0;
    new.sick_days          := 0;
    new.unpaid_days        := 0;
  elsif new.user_id            is distinct from old.user_id
     or new.year               is distinct from old.year
     or new.vacation_days_used is distinct from old.vacation_days_used
     or new.sick_days          is distinct from old.sick_days
     or new.unpaid_days        is distinct from old.unpaid_days then
    raise exception 'Only the entitlement can be edited; used days are counted automatically' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger guard before insert or update on public.absence_balances
  for each row execute function private.guard_absence_balances();

-- ----------------------------------------------------------------------------
-- Guard: absences
-- ----------------------------------------------------------------------------
create function private.guard_absences()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_available integer;
begin
  if private.is_client_request() then
    -- Check ownership before anything else, so error messages below can never
    -- reveal another person's balance.
    if tg_op = 'INSERT' and new.user_id is distinct from private.active_uid() then
      raise exception 'You can only request your own absences' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      new.status      := 'pending';
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    elsif new.user_id     is distinct from old.user_id
       or new.status      is distinct from old.status
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_note is distinct from old.review_note then
      raise exception 'Decisions are made through the approval workflow' using errcode = '42501';
    end if;

    -- Planned leave is requested in advance; sickness can be reported late.
    if new.type in ('vacation', 'unpaid_vacation') and new.start_date < private.today() then
      raise exception 'Vacation must start today or later' using errcode = '22023';
    end if;
    if new.type = 'sick' and new.start_date < private.today() - 30 then
      raise exception 'Sick leave older than 30 days must be entered by an admin' using errcode = '22023';
    end if;
  end if;

  -- The database counts the days. The browser value is ignored.
  if tg_op = 'INSERT' or new.start_date <> old.start_date or new.end_date <> old.end_date then
    new.days := private.working_days(new.start_date, new.end_date);
    if new.days = 0 then
      raise exception 'The selected period contains no working days' using errcode = '22023';
    end if;
  end if;

  if new.type = 'vacation' and new.status = 'pending' then
    v_available := private.vacation_days_available(
      new.user_id, extract(year from new.start_date)::integer, new.id);
    if new.days > v_available then
      raise exception 'Not enough vacation days left (% available, % requested)', v_available, new.days
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger guard before insert or update on public.absences
  for each row execute function private.guard_absences();

-- ----------------------------------------------------------------------------
-- Guard: shifts — right store, active person, no leave on that day.
-- ----------------------------------------------------------------------------
create function private.person_department(p_user uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select department_id from public.profiles
  where id = p_user and is_active
    and (auth.uid() is null or private.can_view_person(p_user));
$$;

create function private.has_approved_absence(p_user uuid, p_from timestamptz, p_to timestamptz)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.uid() is null or private.can_view_person(p_user)) and exists (
    select 1 from public.absences a
    where a.user_id = p_user
      and a.status = 'approved'
      and daterange(a.start_date, a.end_date, '[]')
       && daterange((p_from at time zone private.company_tz())::date,
                    (p_to   at time zone private.company_tz())::date, '[]')
  );
$$;

create function private.guard_shifts()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_client_request() then
    -- Authorise first: the conflict checks below must never tell a manager
    -- anything about people outside their store.
    if not (private.is_admin()
            or (private.manages(new.user_id) and new.department_id = private.current_department())) then
      raise exception 'You can only plan shifts for your own store' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
    elsif new.created_by is distinct from old.created_by then
      raise exception 'created_by cannot be changed' using errcode = '42501';
    end if;
  end if;

  if new.status = 'cancelled' then
    return new;
  end if;

  if private.person_department(new.user_id) is distinct from new.department_id then
    raise exception 'This employee is not active in the selected store' using errcode = '22023';
  end if;

  if private.has_approved_absence(new.user_id, new.starts_at, new.ends_at) then
    raise exception 'This employee has approved leave on that day' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger guard before insert or update on public.shifts
  for each row execute function private.guard_shifts();

-- Employees hear about published, changed and cancelled shifts. Drafts stay silent.
create function private.notify_shift_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_row   public.shifts := coalesce(new, old);
  v_when  text := to_char(v_row.starts_at at time zone private.company_tz(), 'Dy DD.MM. HH24:MI');
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then
      perform private.notify(old.user_id, 'shift', 'Shift cancelled', 'Your shift on ' || v_when || ' was removed.', '/roster');
    end if;
  elsif new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    perform private.notify(new.user_id, 'shift', 'New shift', 'You are scheduled on ' || v_when || '.', '/roster');
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status = 'cancelled' then
    perform private.notify(new.user_id, 'shift', 'Shift cancelled', 'Your shift on ' || v_when || ' was cancelled.', '/roster');
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status = 'published'
        and (new.starts_at <> old.starts_at or new.ends_at <> old.ends_at) then
    perform private.notify(new.user_id, 'shift', 'Shift changed', 'Your shift now starts ' || v_when || '.', '/roster');
  end if;
  return null;
end;
$$;

create trigger notify after insert or update or delete on public.shifts
  for each row execute function private.notify_shift_change();

-- ----------------------------------------------------------------------------
-- Guards: documents, notifications, settings
-- ----------------------------------------------------------------------------
create function private.storage_object_exists(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.uid() is null
          or split_part(p_path, '/', 1) = auth.uid()::text
          or private.is_admin())
     and exists (select 1 from storage.objects where bucket_id = 'documents' and name = p_path);
$$;

create function private.guard_documents()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_client_request() then
    if not (new.user_id = private.active_uid() or private.is_admin()) then
      raise exception 'You can only add your own documents' using errcode = '42501';
    end if;
    new.uploaded_by := auth.uid();
    if not private.storage_object_exists(new.storage_path) then
      raise exception 'Upload the file before registering it' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard before insert on public.documents
  for each row execute function private.guard_documents();

create function private.guard_notifications()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_client_request() and (to_jsonb(new) - 'read_at') <> (to_jsonb(old) - 'read_at') then
    raise exception 'Only the read state of a notification can change' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard before update on public.notifications
  for each row execute function private.guard_notifications();

-- Settings feed date maths everywhere, so a typo must not reach the table.
create function private.guard_settings()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.key = 'timezone' and not exists (
    select 1 from pg_catalog.pg_timezone_names where name = new.value #>> '{}'
  ) then
    raise exception 'Unknown timezone: %', new.value #>> '{}' using errcode = '22023';
  end if;

  if new.key = 'default_vacation_days' and (
    jsonb_typeof(new.value) <> 'number' or (new.value)::numeric not between 0 and 60
  ) then
    raise exception 'Vacation days must be a number between 0 and 60' using errcode = '22023';
  end if;

  if private.is_client_request() then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger guard before insert or update on public.system_settings
  for each row execute function private.guard_settings();

-- ----------------------------------------------------------------------------
-- Least privilege for private functions.
-- Browser sessions may execute only the helpers that RLS policies and the
-- (security invoker) guard triggers call. Everything else — notify(),
-- ensure_balance(), the trigger functions — is reachable only from server
-- code. Trigger functions need no EXECUTE grant: Postgres checks that when
-- the trigger is created, not when it fires.
-- ----------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;
grant execute on function
  private.is_client_request(), private.current_app_role(), private.active_uid(), private.is_admin(),
  private.current_department(), private.manages(uuid), private.can_view_person(uuid),
  private.active_admin_count(), private.company_tz(), private.today(), private.working_days(date, date),
  private.vacation_days_available(uuid, integer, uuid), private.person_department(uuid),
  private.has_approved_absence(uuid, timestamptz, timestamptz), private.storage_object_exists(text)
to authenticated;

-- ============================================================================
-- RPC: the only doors for state changes that need authority
-- ============================================================================

-- Live punch clock. The server's clock is used, never the browser's.
create function public.clock_in(p_department_id uuid default null)
returns public.work_logs
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.work_logs;
begin
  if private.current_app_role() is null then
    raise exception 'Your account is not active' using errcode = '42501';
  end if;
  if exists (select 1 from public.work_logs where user_id = auth.uid() and status = 'open') then
    raise exception 'You are already clocked in' using errcode = 'P0001';
  end if;

  insert into public.work_logs (user_id, department_id, clock_in, source, status)
  values (auth.uid(), coalesce(p_department_id, private.current_department()), now(), 'clock', 'open')
  returning * into v_row;
  return v_row;
exception
  when unique_violation    then raise exception 'You are already clocked in' using errcode = 'P0001';
  when exclusion_violation then raise exception 'This overlaps an existing time entry' using errcode = 'P0001';
end;
$$;

create function public.clock_out(p_break_minutes integer default 0, p_note text default null)
returns public.work_logs
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.work_logs;
  v_constraint text;
begin
  update public.work_logs
     set clock_out     = now(),
         status        = 'submitted',
         break_minutes = greatest(coalesce(p_break_minutes, 0), 0),
         note          = coalesce(nullif(trim(p_note), ''), note)
   where user_id = auth.uid() and status = 'open'
  returning * into v_row;

  if not found then
    raise exception 'You are not clocked in' using errcode = 'P0001';
  end if;
  return v_row;
exception
  when check_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'work_logs_max_16h' then
      raise exception 'This session ran longer than 16 hours. Delete it and add a manual entry instead.' using errcode = 'P0001';
    end if;
    raise exception 'The break is longer than the time worked' using errcode = 'P0001';
end;
$$;

-- Approve or reject a submitted entry. Never your own.
create function public.review_work_log(p_log_id uuid, p_approve boolean, p_note text default null)
returns public.work_logs
language plpgsql security definer set search_path = ''
as $$
declare
  v_log public.work_logs;
begin
  select * into v_log from public.work_logs where id = p_log_id for update;

  if not found or not (private.is_admin() or coalesce(private.manages(v_log.user_id), false)) then
    raise exception 'Entry not found' using errcode = '42501';
  end if;
  if v_log.user_id = auth.uid() then
    raise exception 'You cannot review your own time entries' using errcode = '42501';
  end if;
  if v_log.status <> 'submitted' then
    raise exception 'Only submitted entries can be reviewed' using errcode = 'P0001';
  end if;
  if not p_approve and nullif(trim(p_note), '') is null then
    raise exception 'Please give a reason when rejecting' using errcode = '22023';
  end if;

  update public.work_logs
     set status      = case when p_approve then 'approved'::public.log_status else 'rejected'::public.log_status end,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_note = nullif(trim(p_note), '')
   where id = p_log_id
  returning * into v_log;

  perform private.notify(
    v_log.user_id, 'time',
    case when p_approve then 'Time entry approved' else 'Time entry rejected' end,
    to_char(v_log.clock_in at time zone private.company_tz(), 'DD.MM.YYYY')
      || coalesce(' — ' || v_log.review_note, ''),
    '/time');

  return v_log;
end;
$$;

-- Approve or reject a leave request. Approval books the days and cancels any
-- shifts in that period, in one transaction.
create function public.review_absence(p_absence_id uuid, p_approve boolean, p_note text default null)
returns public.absences
language plpgsql security definer set search_path = ''
as $$
declare
  v_abs  public.absences;
  v_year integer;
  v_left integer;
  v_tz   text := private.company_tz();
begin
  select * into v_abs from public.absences where id = p_absence_id for update;

  if not found or not (private.is_admin() or coalesce(private.manages(v_abs.user_id), false)) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if v_abs.user_id = auth.uid() then
    raise exception 'You cannot review your own request' using errcode = '42501';
  end if;
  if v_abs.status <> 'pending' then
    raise exception 'This request was already decided' using errcode = 'P0001';
  end if;
  if not p_approve and nullif(trim(p_note), '') is null then
    raise exception 'Please give a reason when rejecting' using errcode = '22023';
  end if;

  if p_approve then
    v_year := extract(year from v_abs.start_date)::integer;
    perform private.ensure_balance(v_abs.user_id, v_year);

    select vacation_days_total - vacation_days_used into v_left
    from public.absence_balances
    where user_id = v_abs.user_id and year = v_year
    for update;

    if v_abs.type = 'vacation' and v_abs.days > v_left then
      raise exception 'Not enough vacation days left (% available)', v_left using errcode = 'P0001';
    end if;

    update public.absence_balances set
      vacation_days_used = vacation_days_used + case when v_abs.type = 'vacation' then v_abs.days else 0 end,
      sick_days          = sick_days          + case when v_abs.type = 'sick'     then v_abs.days else 0 end,
      unpaid_days        = unpaid_days        + case when v_abs.type in ('unpaid_vacation', 'unpaid_absence') then v_abs.days else 0 end
    where user_id = v_abs.user_id and year = v_year;

    update public.shifts set status = 'cancelled'
    where user_id = v_abs.user_id
      and status <> 'cancelled'
      and daterange((starts_at at time zone v_tz)::date, (ends_at at time zone v_tz)::date, '[]')
       && daterange(v_abs.start_date, v_abs.end_date, '[]');
  end if;

  update public.absences
     set status      = case when p_approve then 'approved'::public.request_status else 'rejected'::public.request_status end,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_note = nullif(trim(p_note), '')
   where id = p_absence_id
  returning * into v_abs;

  perform private.notify(
    v_abs.user_id, 'absence',
    case when p_approve then 'Absence approved' else 'Absence rejected' end,
    to_char(v_abs.start_date, 'DD.MM.') || ' – ' || to_char(v_abs.end_date, 'DD.MM.YYYY')
      || coalesce(' — ' || v_abs.review_note, ''),
    '/absences');

  return v_abs;
end;
$$;

-- Withdraw a request: pending any time, approved only before it starts.
-- Approved days are given back to the balance.
create function public.cancel_absence(p_absence_id uuid)
returns public.absences
language plpgsql security definer set search_path = ''
as $$
declare
  v_abs public.absences;
begin
  select * into v_abs from public.absences where id = p_absence_id for update;

  if not found or not (v_abs.user_id = auth.uid() or private.is_admin()) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if v_abs.status not in ('pending', 'approved') then
    raise exception 'This request is already closed' using errcode = 'P0001';
  end if;
  if v_abs.status = 'approved' and v_abs.start_date <= private.today() and not private.is_admin() then
    raise exception 'This absence has already started. Please contact your manager.' using errcode = 'P0001';
  end if;

  if v_abs.status = 'approved' then
    update public.absence_balances set
      vacation_days_used = vacation_days_used - case when v_abs.type = 'vacation' then v_abs.days else 0 end,
      sick_days          = sick_days          - case when v_abs.type = 'sick'     then v_abs.days else 0 end,
      unpaid_days        = unpaid_days        - case when v_abs.type in ('unpaid_vacation', 'unpaid_absence') then v_abs.days else 0 end
    where user_id = v_abs.user_id and year = extract(year from v_abs.start_date)::integer;
  end if;

  update public.absences set status = 'cancelled' where id = p_absence_id returning * into v_abs;
  return v_abs;
end;
$$;

-- Hours report. SECURITY INVOKER on purpose: it runs with the caller's own
-- RLS, so a manager gets their store, an admin gets everyone, an employee
-- gets only themselves — from the same function.
create function public.hours_report(p_from date, p_to date)
returns table (
  user_id            uuid,
  full_name          text,
  department_name    text,
  contracted_minutes integer,
  approved_minutes   integer,
  pending_minutes    integer,
  overtime_minutes   integer,
  absence_days       integer
)
language plpgsql stable security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  v_tz text := private.company_tz();
begin
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'Choose a period of up to one year' using errcode = '22023';
  end if;

  return query
  with people as (
    select p.id, p.full_name, d.name as department_name,
           round(coalesce(p.weekly_hours, 0) * 60 * private.working_days(p_from, p_to) / 5.0)::integer as contracted
    from public.profiles p
    left join public.departments d on d.id = p.department_id
    where p.is_active
  ),
  logs as (
    select w.user_id,
           coalesce(sum(w.net_minutes) filter (where w.status = 'approved'), 0)::integer  as approved,
           coalesce(sum(w.net_minutes) filter (where w.status = 'submitted'), 0)::integer as pending
    from public.work_logs w
    where (w.clock_in at time zone v_tz)::date between p_from and p_to
    group by w.user_id
  ),
  leave_days as (
    select a.user_id,
           sum(private.working_days(greatest(a.start_date, p_from), least(a.end_date, p_to)))::integer as days
    from public.absences a
    where a.status = 'approved' and a.start_date <= p_to and a.end_date >= p_from
    group by a.user_id
  )
  select pe.id, pe.full_name, pe.department_name,
         pe.contracted,
         coalesce(l.approved, 0),
         coalesce(l.pending, 0),
         coalesce(l.approved, 0) - pe.contracted,
         coalesce(lv.days, 0)
  from people pe
  left join logs  l  on l.user_id  = pe.id
  left join leave_days lv on lv.user_id = pe.id
  order by pe.department_name nulls last, pe.full_name;
end;
$$;

revoke all on function public.clock_in(uuid), public.clock_out(integer, text),
                       public.review_work_log(uuid, boolean, text), public.review_absence(uuid, boolean, text),
                       public.cancel_absence(uuid), public.hours_report(date, date) from public, anon;
grant execute on function public.clock_in(uuid), public.clock_out(integer, text),
                          public.review_work_log(uuid, boolean, text), public.review_absence(uuid, boolean, text),
                          public.cancel_absence(uuid), public.hours_report(date, date) to authenticated;
