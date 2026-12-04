<p align="center">
  <img src="assets/banner.svg" alt="HR Ecosystem — time tracking, rosters, absences and employee records" width="100%" />
</p>

<p align="center">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white&labelColor=0b0f19" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white&labelColor=0b0f19" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%2015-3ECF8E?logo=supabase&logoColor=white&labelColor=0b0f19" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind-liquid%20glass-38BDF8?logo=tailwindcss&logoColor=white&labelColor=0b0f19" />
  <img alt="Database tests" src="https://img.shields.io/badge/RLS%20tests-60%20passing-7B68EE?labelColor=0b0f19" />
</p>

<p align="center">
  <b>A role-based workforce platform for multi-store teams.</b><br/>
  Employees clock hours and request leave, managers plan rosters and approve, admins run the company,<br/>
  and every rule is enforced <b>inside PostgreSQL</b>, where no browser can bypass it.
</p>

<p align="center">
  <a href="docs/01-architecture.md">Architecture</a> ·
  <a href="docs/02-database.md">Database</a> ·
  <a href="docs/03-security.md">Security</a> ·
  <a href="docs/04-business-logic.md">Business logic</a> ·
  <a href="docs/05-build-story.md">Build story</a>
</p>

---

## Screenshots

<p align="center">
  <img src="assets/screenshots/admin-dashboard.png" alt="Admin dashboard: system administration overview" width="100%" />
</p>

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/employee-dashboard.png" alt="Employee dashboard with clock-in, next shift and time-off cards" /><p align="center"><sub><b>Employee dashboard</b>: clock in, next shift, request time off</sub></p></td>
    <td width="50%"><img src="assets/screenshots/manager-dashboard.png" alt="Manager dashboard with team stats and roster creation" /><p align="center"><sub><b>Manager dashboard</b>: team, hours, roster creation</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="assets/screenshots/employees.png" alt="Employee directory with filters" /><p align="center"><sub><b>All employees</b>: directory, filters, invite</sub></p></td>
    <td width="50%"><img src="assets/screenshots/team-overview.png" alt="Team overview with live status and weekly progress" /><p align="center"><sub><b>Team overview</b>: live status, weekly progress</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="assets/screenshots/time-management.png" alt="Time management approvals" /><p align="center"><sub><b>Time management</b>: approve hours and leave</sub></p></td>
    <td width="50%"><img src="assets/screenshots/make-a-roster.png" alt="Roster planner week grid" /><p align="center"><sub><b>Make a roster</b>: drafts, publish, leave blocked</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="assets/screenshots/time-tracking.png" alt="Time tracking with live session and weekly overview" /><p align="center"><sub><b>Time tracking</b>: live session, weekly overview</sub></p></td>
    <td width="50%"><img src="assets/screenshots/bank-details.png" alt="Bank details visible to the employee and HR only" /><p align="center"><sub><b>Bank details</b>: self + HR only, changes alert admins</sub></p></td>
  </tr>
</table>

<sub>Screenshots use fictional demo data.</sub>

## What it does

| 👤 Employee | 🧑‍💼 Manager | 🛡️ Admin |
|---|---|---|
| Live **clock in / out** with automatic legal breaks | **Live board** of who is working right now | **Invite** people, assign stores and roles |
| **Manual time entries** with a net-hours preview | **Approve** time entries and leave (never their own) | Maintain **payroll data** (tax ID, tax class, insurance) |
| **Absence requests** with live balance check | **Make a Roster**: draft a week, publish, team gets notified |
| | **Team Schedule**: today's shifts vs. live clock-ins (present / late) | Manage **stores**, **public holidays**, **settings** |
| **Roster** calendar of published shifts | **Reports**: contracted vs approved hours, overtime, CSV export | Read-only **audit trail** of every change |
| **Documents** (contracts, sick notes) in a private vault | | Company-wide reports |
| **Profile**: personal, payroll, bank, emergency contact | | |
| **Inbox** with live notifications | | |

## How it is built

```mermaid
flowchart LR
  UI["React + TypeScript<br/>liquid-glass UI"] -->|"JWT · public anon key"| API["Supabase API"]
  API --> RLS{{"Row Level Security"}}
  RLS --> DB[("PostgreSQL<br/>15 tables")]
  TRG["Guard triggers<br/>legal-break rules<br/>audit trail"] --> DB
  RPC["Server functions<br/>clock · approve · report"] --> DB
  UI -->|admins only| EF["Edge Function<br/>(service key stays server-side)"]
```

**The principle:** the UI is for convenience, the database is the law. Hours, legal breaks, absence days, leave balances, double-booking checks and approval rights are all decided by Postgres. The browser previews them, but it never decides them. → [Architecture](docs/01-architecture.md)

## Security highlights

- **Sensitive data split by audience.** Bank, payroll and personal data live in separate tables that a manager has *no policy* to read. → [Database](docs/02-database.md)
- **Five layers:** table privileges → RLS → column guard triggers → authority-checking server functions → constraints. → [Security](docs/03-security.md)
- **No self-approval,** no self-promotion, never zero admins, and deactivation cuts access on the next request.
- **GDPR-minded:** sick leave stores no reason, managers can't open documents, and the audit log records *which* field changed, never the IBAN itself.
- **Invite-only accounts.** The service key exists only inside an Edge Function, and roles can't be smuggled in through sign-up data.
- **No secrets in this repository.** CI scans every push with gitleaks.

### v1 → v2

The first version was a fast prototype. v2 is a full rewrite after a security review. 15 issues were fixed, each covered by a test named `GAP FIXED`:

| v1 issue | v2 |
|---|---|
| Managers could move themselves into another store | Store is admin-only (guard trigger) |
| Managers could read IBAN and tax data | Separate tables, self + admin only |
| Managers could approve their own vacation | Server function refuses `owner = reviewer` |
| Hours editable after approval | Approved entries are locked |
| Hours calculated in the browser | Generated column + legal-break trigger |
| Night shifts impossible | `timestamptz` ranges across midnight |
| Double bookings possible | Exclusion constraints (`btree_gist`) |

→ [Full build story and all 15 findings](docs/05-build-story.md)

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript (strict), Vite 6, React Router 6 |
| Design system | Tailwind CSS with liquid-glass design tokens, Radix Dialog, Lucide icons |
| Data & forms | TanStack Query 5, React Hook Form, Zod, date-fns |
| Backend | Supabase: PostgreSQL 15, Auth, Storage, Realtime, Edge Functions (Deno) |
| Database features | RLS, `SECURITY DEFINER` functions, generated columns, exclusion constraints, triggers |
| Testing | PGlite (real Postgres in WebAssembly) for 60 RLS/workflow tests, Vitest for 22 unit tests |
| CI | GitHub Actions: typecheck, tests, build, gitleaks secret scan |

## Run it locally

```bash
git clone https://github.com/jamir076/hr-ecosystem.git
cd hr-ecosystem
npm install

# Tests need no database, no Docker and no keys:
npm run check          # typecheck + unit tests + 60 database tests

# Full app with a local Supabase (requires the Supabase CLI and Docker):
supabase start                       # applies migrations + seed.sql
cp .env.example .env.local           # paste the local URL + anon key from `supabase status`
npm run dev                          # http://localhost:8080
```

For demo accounts in your **local** instance, use `scripts/seed-demo.mjs`. It refuses to run against anything but localhost.

## Project structure

```
├── supabase/
│   ├── migrations/        5 migrations: foundation → tables → security → rules → audit/storage
│   ├── functions/         invite-user Edge Function
│   ├── config.toml        invite-only auth, password policy
│   └── seed.sql           fictional stores + public holidays
├── tests/db/              RLS & workflow tests (run on PGlite)
├── src/
│   ├── features/          data hooks per domain
│   ├── pages/             screens (team/ and admin/ lazy-loaded)
│   ├── components/        layout, liquid-glass UI kit, feature dialogs
│   └── lib/               time maths, validation, error messages (+ unit tests)
└── docs/                  architecture, database, security, logic, build story
```

---

<p align="center"><sub>Designed and built by <a href="https://github.com/jamir076">jamir076</a>. All names, stores and numbers in this repository are fictional.<br/>© 2026 jamir076. All rights reserved. This code is published for viewing; no license to reuse it is granted.</sub></p>
