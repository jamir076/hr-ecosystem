# 1 · Architecture — how the system works

HR Ecosystem has two parts: a **React single-page app** that people use in the browser, and a **Supabase backend** (PostgreSQL, Auth, Storage, Realtime, Edge Functions).

The most important design decision: **the database is the security boundary, not the app.**

## The big picture

```mermaid
flowchart LR
  subgraph Browser["Browser — React + TypeScript"]
    UI["Pages & forms<br/>(Tailwind, liquid-glass UI)"]
    RQ["React Query<br/>cache + live updates"]
    SB["supabase-js<br/>(public anon key only)"]
    UI --> RQ --> SB
  end

  subgraph Supabase["Supabase"]
    AUTH["Auth<br/>login · invite · JWT"]
    API["REST API (PostgREST)<br/>+ Realtime"]
    subgraph PG["PostgreSQL"]
      RLS{{"Row Level Security<br/>who may see / change each row"}}
      TRG["Triggers<br/>guards · break rules · audit"]
      RPC["Server functions<br/>clock in/out · approvals · reports"]
      DATA[("Tables")]
      RLS --> DATA
      TRG --> DATA
      RPC --> DATA
    end
    ST["Storage<br/>private 'documents' bucket"]
    EF["Edge Function<br/>invite-user (holds service key)"]
  end

  SB -- "JWT on every request" --> API --> RLS
  SB --> AUTH
  SB --> ST
  SB -- "admins only" --> EF --> AUTH
```

## Why the database decides, not the browser

Anything that runs in a browser can be changed by the person using it. Someone could edit the JavaScript, or skip the UI and call the API directly with their login token. So the app treats the UI as **convenience** and the database as **law**:

| Concern | Where it is enforced | What the UI does |
|---|---|---|
| Who can see a row | RLS policies in Postgres | Hides menu items the user can't use |
| Who can change a column | Guard triggers | Disables fields, shows hints |
| Net hours, breaks, absence days | Generated columns and triggers | Shows a preview before saving |
| Approvals | `SECURITY DEFINER` functions | Approve / reject buttons |
| Double bookings | Exclusion constraints | Shows a friendly error |

If someone opens the browser console and sends `update work_logs set status = 'approved'`, the database refuses. The test suite checks exactly this kind of request (see [`tests/db`](../tests/db)).

## A request, step by step

Here is what happens when an employee submits a manual time entry:

```mermaid
sequenceDiagram
  actor E as Employee
  participant UI as React form
  participant API as Supabase API
  participant DB as PostgreSQL

  E->>UI: 08:00–16:00, break 0
  UI->>UI: Zod validation + preview "7h 30m (30 min legal break)"
  UI->>API: INSERT work_logs (JWT of Emma)
  API->>DB: SET ROLE authenticated, auth.uid() = Emma
  DB->>DB: guard trigger: force source=manual, status=submitted
  DB->>DB: rules trigger: break 0 → 30 (ArbZG §4)
  DB->>DB: net_minutes generated = 450
  DB->>DB: exclusion constraint: no overlap with other entries
  DB->>DB: RLS WITH CHECK: user_id = Emma ✔
  DB-->>UI: the saved row
  UI-->>E: toast "Submitted for approval"
```

## Frontend structure

```
src/
├── App.tsx                 Routes, built from the same PATHS the sidebar uses
├── main.tsx                Providers: React Query, Auth, toasts
├── providers/AuthProvider  Session + role + profile, loaded once per login
├── components/
│   ├── ProtectedRoute      Navigation guard (UX only — RLS is the real guard)
│   ├── layout/             Sidebar, header, live clock button, support dialog
│   ├── ui/                 Liquid-glass design system: buttons, forms, dialog, cards
│   └── time · absences · planner   Feature dialogs with Zod validation
├── features/               Data hooks per domain (one file each)
├── pages/                  One file per screen; team/ and admin/ are lazy-loaded
├── lib/                    Pure helpers: time maths, validation, error messages
└── types/models.ts         Row types
```

**Data flow:** pages call hooks in `features/` → hooks use `supabase-js` → results are cached by React Query. Every write goes through one helper, `useAction`, which shows a success or error toast and refreshes the affected lists. Errors are never silent.

**Live updates:** the inbox badge and the "who is clocked in" board subscribe to Supabase Realtime. Realtime applies the same RLS rules, so a manager only receives events for their own store.

**Code splitting:** manager and admin screens are separate bundles that load on demand. Employees never download admin code.

## Backend structure

```
supabase/
├── migrations/
│   ├── …01_foundation.sql            enums, private schema, helpers
│   ├── …02_tables.sql                every table + constraints
│   ├── …03_security.sql              RLS helpers, grants, policies
│   ├── …04_business_rules.sql        guards, triggers, server functions
│   └── …05_audit_storage_realtime.sql audit trail, file bucket, realtime
├── functions/invite-user/            Edge Function (service key stays server-side)
├── config.toml                       invite-only sign-up, password policy
└── seed.sql                          fictional stores + public holidays
```

Next: [the database →](02-database.md)
