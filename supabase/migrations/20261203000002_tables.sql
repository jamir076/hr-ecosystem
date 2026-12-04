-- ============================================================================
-- 02 · TABLES
-- Sensitive data is split by who is allowed to see it:
--
--   profiles           → name, job, store, contract hours   (self, own manager, admin)
--   employee_personal  → birth date, address, emergency      (self, admin)
--   employee_payroll   → tax ID, social security, insurance  (self read-only, admin)
--   employee_bank      → IBAN, BIC, account holder           (self, admin)
--
-- Row Level Security works per row, not per column. Putting payroll and bank
-- data in their own tables is what guarantees a manager can never read them.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Organisation
-- ----------------------------------------------------------------------------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(trim(name)) between 2 and 80),
  address     text check (length(address) <= 200),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Public holidays are excluded when absence days are counted.
create table public.public_holidays (
  holiday_date date primary key,
  name         text not null check (length(name) <= 80)
);

-- Key/value configuration (company timezone, default vacation days, ...).
create table public.system_settings (
  key          text primary key check (key ~ '^[a-z][a-z0-9_]{1,62}$'),
  value        jsonb not null,
  description  text,
  is_public    boolean not null default false,
  updated_by   uuid,
  updated_at   timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- People
-- ----------------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null unique,
  full_name      text not null check (length(trim(full_name)) between 2 and 120),
  preferred_name text check (length(preferred_name) <= 60),
  avatar_url     text check (length(avatar_url) <= 500),
  -- Employment terms: visible to the manager, editable by admins only.
  job_title      text check (length(job_title) <= 80),
  department_id  uuid references public.departments (id) on delete set null,
  contract_type  public.contract_type,
  weekly_hours   numeric(4,1) check (weekly_hours between 0 and 48),
  hired_on       date,
  contract_ends  date check (contract_ends is null or hired_on is null or contract_ends >= hired_on),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- One role per user, kept apart from the profile so that editing your own
-- profile can never touch your privileges.
create table public.user_roles (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  role        public.app_role not null default 'employee',
  updated_at  timestamptz not null default now()
);

create table public.employee_personal (
  user_id                  uuid primary key references public.profiles (id) on delete cascade,
  date_of_birth            date check (date_of_birth > date '1900-01-01'),
  gender                   text check (length(gender) <= 40),
  nationality              text check (length(nationality) <= 60),
  phone                    text check (phone ~ '^\+?[0-9 ()/-]{5,25}$'),
  street                   text check (length(street) <= 120),
  postal_code              text check (length(postal_code) <= 12),
  city                     text check (length(city) <= 80),
  country                  text check (length(country) <= 60),
  emergency_contact_name   text check (length(emergency_contact_name) <= 120),
  emergency_contact_relation text check (length(emergency_contact_relation) <= 40),
  emergency_contact_phone  text check (emergency_contact_phone ~ '^\+?[0-9 ()/-]{5,25}$'),
  updated_at               timestamptz not null default now()
);

create table public.employee_payroll (
  user_id                uuid primary key references public.profiles (id) on delete cascade,
  tax_id                 text check (tax_id ~ '^[0-9]{11}$'),                 -- German Steuer-ID
  social_security_number text check (social_security_number ~ '^[0-9]{2}[0-9]{6}[A-Z][0-9]{3}$'),
  tax_class              smallint check (tax_class between 1 and 6),
  health_insurance       text check (length(health_insurance) <= 80),
  payroll_type           public.payroll_type,
  updated_at             timestamptz not null default now()
);

create table public.employee_bank (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  iban            text check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  bic             text check (bic ~ '^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$'),
  account_holder  text check (length(account_holder) <= 120),
  updated_at      timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Time tracking
-- A running clock is a row with clock_out = null and status 'open'.
-- Net minutes are computed by the database, never sent by the browser.
-- ----------------------------------------------------------------------------
create table public.work_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  department_id  uuid references public.departments (id) on delete set null,
  clock_in       timestamptz not null,
  clock_out      timestamptz,
  break_minutes  integer not null default 0 check (break_minutes between 0 and 600),
  net_minutes    integer generated always as (
                   case when clock_out is null then null
                        else (extract(epoch from (clock_out - clock_in)) / 60)::integer - break_minutes
                   end
                 ) stored,
  source         public.log_source not null default 'manual',
  status         public.log_status not null default 'submitted',
  note           text check (length(note) <= 500),
  reviewed_by    uuid references public.profiles (id) on delete set null,
  reviewed_at    timestamptz,
  review_note    text check (length(review_note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint work_logs_open_iff_running check ((clock_out is null) = (status = 'open')),
  constraint work_logs_out_after_in     check (clock_out is null or clock_out > clock_in),
  constraint work_logs_max_16h          check (clock_out is null or clock_out <= clock_in + interval '16 hours'),
  constraint work_logs_break_fits       check (clock_out is null or break_minutes * interval '1 minute' < clock_out - clock_in),
  -- No two entries for the same person may overlap (night shifts work: a range can cross midnight).
  constraint work_logs_no_overlap exclude using gist (
    user_id with =,
    tstzrange(clock_in, coalesce(clock_out, 'infinity'::timestamptz)) with &&
  ) where (status <> 'rejected')
);

-- Only one running clock per person.
create unique index work_logs_one_open_session on public.work_logs (user_id) where status = 'open';
create index work_logs_user_clock_in on public.work_logs (user_id, clock_in desc);
create index work_logs_department    on public.work_logs (department_id, clock_in desc);

-- ----------------------------------------------------------------------------
-- Absences
-- ----------------------------------------------------------------------------
create table public.absences (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type         public.absence_type not null,
  start_date   date not null,
  end_date     date not null,
  days         integer not null default 0,          -- working days, set by trigger
  reason       text check (length(reason) <= 500),
  status       public.request_status not null default 'pending',
  reviewed_by  uuid references public.profiles (id) on delete set null,
  reviewed_at  timestamptz,
  review_note  text check (length(review_note) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint absences_valid_range check (end_date >= start_date),
  -- Balances are yearly; a request across New Year is filed as two requests.
  constraint absences_single_year check (extract(year from start_date) = extract(year from end_date)),
  -- Health data minimisation (GDPR Art. 9): a sick report never carries a reason.
  constraint absences_sick_no_reason check (type <> 'sick' or reason is null),
  constraint absences_no_overlap exclude using gist (
    user_id with =,
    daterange(start_date, end_date, '[]') with &&
  ) where (status in ('pending', 'approved'))
);

create index absences_user_dates on public.absences (user_id, start_date desc);
create index absences_pending    on public.absences (status) where status = 'pending';

create table public.absence_balances (
  user_id             uuid not null references public.profiles (id) on delete cascade,
  year                integer not null check (year between 2000 and 2100),
  vacation_days_total integer not null default 25 check (vacation_days_total between 0 and 60),
  vacation_days_used  integer not null default 0 check (vacation_days_used >= 0),
  sick_days           integer not null default 0 check (sick_days >= 0),
  unpaid_days         integer not null default 0 check (unpaid_days >= 0),
  updated_at          timestamptz not null default now(),
  primary key (user_id, year)
);

-- ----------------------------------------------------------------------------
-- Rosters
-- ----------------------------------------------------------------------------
create table public.shifts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  department_id  uuid not null references public.departments (id) on delete cascade,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  status         public.shift_status not null default 'draft',
  note           text check (length(note) <= 300),
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint shifts_valid_range check (ends_at > starts_at and ends_at <= starts_at + interval '16 hours'),
  constraint shifts_no_overlap exclude using gist (
    user_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status <> 'cancelled')
);

create index shifts_user_start       on public.shifts (user_id, starts_at);
create index shifts_department_start on public.shifts (department_id, starts_at);

-- ----------------------------------------------------------------------------
-- Documents (files live in the private "documents" storage bucket)
-- ----------------------------------------------------------------------------
create table public.documents (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  name           text not null check (length(name) between 1 and 160),
  document_type  public.document_type not null,
  storage_path   text not null unique,
  size_bytes     integer not null check (size_bytes between 1 and 10485760),   -- 10 MB
  mime_type      text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg')),
  uploaded_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  -- A file must sit in its owner's folder: "<user_id>/<file>".
  constraint documents_path_in_owner_folder check (split_part(storage_path, '/', 1) = user_id::text)
);

create index documents_user on public.documents (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Inbox
-- ----------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('absence', 'time', 'shift', 'system')),
  title       text not null check (length(title) <= 120),
  body        text check (length(body) <= 500),
  link        text check (link ~ '^/[a-z0-9/_-]*$'),        -- in-app paths only
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index notifications_user_unread on public.notifications (user_id, created_at desc) where read_at is null;

-- ----------------------------------------------------------------------------
-- Audit trail (append-only, written by triggers only)
-- ----------------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  actor_id         uuid,
  action           text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name       text not null,
  record_id        text,
  changed_columns  text[],
  old_values       jsonb,      -- null for sensitive tables: we log THAT it changed, never the value
  new_values       jsonb,
  created_at       timestamptz not null default now()
);

create index audit_logs_table_time on public.audit_logs (table_name, created_at desc);

-- ----------------------------------------------------------------------------
-- updated_at triggers
-- ----------------------------------------------------------------------------
create trigger touch before update on public.departments       for each row execute function private.touch_updated_at();
create trigger touch before update on public.system_settings   for each row execute function private.touch_updated_at();
create trigger touch before update on public.profiles          for each row execute function private.touch_updated_at();
create trigger touch before update on public.user_roles        for each row execute function private.touch_updated_at();
create trigger touch before update on public.employee_personal for each row execute function private.touch_updated_at();
create trigger touch before update on public.employee_payroll  for each row execute function private.touch_updated_at();
create trigger touch before update on public.employee_bank     for each row execute function private.touch_updated_at();
create trigger touch before update on public.work_logs         for each row execute function private.touch_updated_at();
create trigger touch before update on public.absences          for each row execute function private.touch_updated_at();
create trigger touch before update on public.absence_balances  for each row execute function private.touch_updated_at();
create trigger touch before update on public.shifts            for each row execute function private.touch_updated_at();
