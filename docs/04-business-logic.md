# 4 · Business logic — how the workflows behave

## Time tracking

There are two ways to record time. Both end in the same approval flow.

```mermaid
stateDiagram-v2
  [*] --> open: clock_in()
  open --> submitted: clock_out()
  [*] --> submitted: manual entry
  submitted --> approved: manager approves
  submitted --> rejected: manager rejects (reason required)
  rejected --> submitted: employee corrects
  approved --> [*]: locked for payroll
  open --> [*]: employee deletes (forgot to clock out)
  submitted --> [*]: employee deletes
```

**Live clock.** `clock_in()` stores the **server's** time, not the browser's, so nobody can clock in "at 08:00" from their sofa at 09:30. A partial unique index allows only one running clock per person.

**Net hours** are a generated column:

```
net minutes = (clock_out − clock_in) − break minutes
```

**Automatic legal breaks** (German Working Hours Act, ArbZG §4). If the entered break is shorter than the legal minimum, the minimum is applied:

| Time worked (without break) | Minimum break |
|---|---|
| up to 6 h | none |
| more than 6 h | 30 min |
| more than 9 h | 45 min |

The form previews this before saving ("7h 30m — includes the legal minimum break of 30 min"), using the same thresholds as the database trigger.

**Other limits:** no entry longer than 16 h, none in the future, no overlap with another entry. Night shifts across midnight are a single entry.

## Absences

```mermaid
stateDiagram-v2
  [*] --> pending: employee requests
  pending --> approved: manager approves → days booked, clashing shifts cancelled
  pending --> rejected: manager rejects (reason required)
  pending --> cancelled: employee withdraws
  approved --> cancelled: withdrawn before start → days returned
```

**Day counting** happens in the database: Monday–Friday in the range, minus `public_holidays`. Whatever day count the browser sends is ignored.

**Balance check, twice:**
1. On request: `requested ≤ entitlement − used − other pending requests`. You can't stack pending requests beyond your balance.
2. On approval, inside a locked transaction: `requested ≤ entitlement − used`.

**Approval is one transaction** (`review_absence`). It books the days into `absence_balances`, cancels every shift in the period (the employee is notified by trigger), records the reviewer and notifies the employee. If any step fails, none of it happens.

**Types:** vacation (uses entitlement), sick leave (counted, no reason stored), unpaid vacation day, unpaid absence (both counted as unpaid days).

**Rules:** vacation starts today or later. Sick leave can be reported up to 30 days back. A request can't span New Year, because balances are per year.

## Rosters

```mermaid
flowchart LR
  P["Manager plans the week<br/>(one shift or Mon–Fri at once)"] --> D["Drafts<br/>invisible to employees"]
  D -->|Publish week| PUB["Published"]
  PUB -->|trigger| N["Inbox message:<br/>'New shift Mon 03.03. 09:00'"]
  PUB -->|time changed| N2["'Shift changed'"]
  PUB -->|absence approved / removed| C["Cancelled → 'Shift cancelled'"]
```

The database refuses:
- a shift for someone outside the manager's store
- double-booking (exclusion constraint)
- a shift on a day of approved leave
- a shift for an inactive employee, or in a store the employee doesn't work in

A week of shifts is inserted in **one request**. If one day clashes, nothing is saved, so a half-created week can't happen.

## Reports

`hours_report(from, to)` is one function for every role. It runs as `SECURITY INVOKER`, so it uses the caller's own RLS: a manager gets their store, an admin gets the company, and an employee gets only themselves.

| Column | Meaning |
|---|---|
| Contracted | weekly hours × working days in period ÷ 5 |
| Approved | sum of approved net minutes |
| Pending | submitted, not yet approved |
| Overtime | approved − contracted |
| Absence days | approved absence working days within the period |

The CSV export escapes cells and neutralises values starting with `=`, `+`, `-` or `@`, so a name like `=HYPERLINK(...)` can't run as a formula in Excel (CSV injection).

## Notifications

Only server code writes to the inbox: the approval functions and the shift trigger. The browser can mark a message read or delete it, and nothing else. New messages arrive live through Supabase Realtime.

## Invitations

```mermaid
sequenceDiagram
  actor A as Admin
  participant F as Edge Function invite-user
  participant DB as Postgres
  participant Auth as Supabase Auth
  A->>F: POST {email, name, role, store} + admin JWT
  F->>DB: my_role() using the ADMIN's token
  DB-->>F: 'admin' ✔
  F->>Auth: inviteUserByEmail (service key, server-side)
  Auth->>DB: insert auth.users → trigger creates profile with role 'employee'
  F->>DB: set store, job title, role
  Auth-->>A: e-mail to new employee → /set-password
```

Next: [the build story →](05-build-story.md)
