# 2 · The database — tables and how they connect

The data model follows one rule: **group data by who is allowed to see it.**

Row Level Security decides access per *row*, not per *column*. If an IBAN sat in the same row as an employee's name, any manager allowed to see the name would see the IBAN too. That is why personal, payroll and bank data each have their own table.

## Entity-relationship diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "creates (trigger)"
  PROFILES ||--|| USER_ROLES : has
  PROFILES ||--|| EMPLOYEE_PERSONAL : has
  PROFILES ||--|| EMPLOYEE_PAYROLL : has
  PROFILES ||--|| EMPLOYEE_BANK : has
  DEPARTMENTS ||--o{ PROFILES : employs
  PROFILES ||--o{ WORK_LOGS : records
  DEPARTMENTS ||--o{ WORK_LOGS : "worked at"
  PROFILES ||--o{ ABSENCES : requests
  PROFILES ||--o{ ABSENCE_BALANCES : "has per year"
  PROFILES ||--o{ SHIFTS : "is scheduled"
  DEPARTMENTS ||--o{ SHIFTS : "planned in"
  PROFILES ||--o{ DOCUMENTS : owns
  PROFILES ||--o{ NOTIFICATIONS : receives

  PROFILES {
    uuid id PK
    text email
    text full_name
    uuid department_id FK
    text job_title
    contract_type contract_type
    numeric weekly_hours
    bool is_active
  }
  USER_ROLES {
    uuid user_id PK
    app_role role "employee | manager | admin"
  }
  EMPLOYEE_PERSONAL {
    uuid user_id PK
    date date_of_birth
    text phone
    text address_fields
    text emergency_contact
  }
  EMPLOYEE_PAYROLL {
    uuid user_id PK
    text tax_id
    text social_security_number
    smallint tax_class
    text health_insurance
  }
  EMPLOYEE_BANK {
    uuid user_id PK
    text iban
    text bic
    text account_holder
  }
  WORK_LOGS {
    uuid id PK
    timestamptz clock_in
    timestamptz clock_out
    int break_minutes
    int net_minutes "generated"
    log_source source "clock | manual"
    log_status status "open | submitted | approved | rejected"
  }
  ABSENCES {
    uuid id PK
    absence_type type
    date start_date
    date end_date
    int days "counted by trigger"
    request_status status
  }
  ABSENCE_BALANCES {
    uuid user_id PK
    int year PK
    int vacation_days_total
    int vacation_days_used
  }
  SHIFTS {
    uuid id PK
    timestamptz starts_at
    timestamptz ends_at
    shift_status status "draft | published | cancelled"
  }
```

Not shown, to keep the diagram readable: `public_holidays`, `system_settings` and `audit_logs` (see below).

## The tables

### People

| Table | What it holds | Who can see it |
|---|---|---|
| `profiles` | Name, e-mail, store, job title, contract hours, active flag | The person, their store manager, admins |
| `user_roles` | Exactly one role per person | The person, their manager, admins. Only admins change it |
| `employee_personal` | Birth date, gender, nationality, phone, address, emergency contact | **The person and admins only** |
| `employee_payroll` | Tax ID, social security number, tax class, health insurance | **The person (read-only) and admins** |
| `employee_bank` | IBAN, BIC, account holder | **The person and admins only** |

A new login automatically gets all five rows through the `on_auth_user_created` trigger, always with the lowest role (`employee`). The role is **never** read from sign-up data, because the person signing up controls that data.

### Work

| Table | What it holds | Key rules |
|---|---|---|
| `work_logs` | One row per worked period. A running clock is a row with `clock_out = null` | Net minutes are a *generated column*. No two entries for one person may overlap. Max 16 h. Only one running clock per person |
| `absences` | Vacation, sick leave, unpaid days, with a review status | `days` is counted by the database (weekdays minus holidays). No overlapping requests. Sick leave never stores a reason |
| `absence_balances` | Entitlement and used days per person per year | "Used" counters change only through the approval functions |
| `shifts` | Planned shifts per store | Drafts are invisible to employees. No double booking. No shifts on approved-leave days |

### Organisation and system

| Table | What it holds |
|---|---|
| `departments` | Stores and branches |
| `public_holidays` | Days excluded when counting absence days |
| `system_settings` | Company timezone, default vacation days, support e-mail (validated by a trigger) |
| `documents` | Metadata for files in the private storage bucket |
| `notifications` | The inbox, written only by server code |
| `audit_logs` | Append-only change history |

## Constraints that do real work

Several business rules are plain table constraints. That makes them impossible to bypass, and easy to read:

```sql
-- Nobody can be in two places at once (needs the btree_gist extension).
constraint work_logs_no_overlap exclude using gist (
  user_id with =,
  tstzrange(clock_in, coalesce(clock_out, 'infinity')) with &&
) where (status <> 'rejected')

-- The database computes the hours. The browser can't send a wrong total.
net_minutes integer generated always as (
  (extract(epoch from (clock_out - clock_in)) / 60)::integer - break_minutes
) stored

-- Health data minimisation (GDPR Art. 9).
constraint absences_sick_no_reason check (type <> 'sick' or reason is null)

-- A document must sit in its owner's folder.
constraint documents_path_in_owner_folder check (split_part(storage_path, '/', 1) = user_id::text)
```

Formats are validated in the database too: IBAN, BIC, the 11-digit German tax ID, the social security number pattern and phone numbers.

## Design choices

- **`timestamptz` everywhere**, never `timestamp`. A shift from 22:00 to 06:00 is one row with two real points in time. There is no "end time before start time" problem, and the night shifts v1 couldn't store work naturally.
- **Enums instead of text** for every status and type. A typo like `'aproved'` fails at write time instead of silently breaking a filter.
- **Deactivate, don't delete.** `is_active = false` cuts all access at once and keeps payroll history intact.
- **Indexes on every column used by a policy or a list** (`user_id`, dates, department), so RLS checks stay fast as data grows.

Next: [security rules →](03-security.md)
