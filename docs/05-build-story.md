# 5 · Build story — from prototype to hardened v2

## Who did what

The strategy, the product idea, the planning, the role model and the database design are my own work. I decided what the system must do, who may see what, and how the data is structured.

I used AI tools to help with the implementation:
- **Lovable** (an AI app builder) to build the first prototype quickly
- **Claude** (Anthropic) to help rewrite the code for v2, review it for security, and write the tests and documentation

The AI wrote code from my plan. The decisions about what to build, and why, were mine.

## Phase 1 — Prototype (v1)

I built the first version quickly with Lovable on top of **Supabase**. The goal was to get the full workflow in front of real users fast: employees clocking hours, managers building rosters, admins managing stores.

v1 proved the product idea:
- a three-role model (employee → manager → admin)
- a dark "liquid glass" interface that people liked using
- the main flows: time tracking, absence requests, roster planning, employee records

## Phase 2 — Review

Before publishing anything, v1 was reviewed line by line against one question: **"What can a logged-in user do if they skip the UI and talk to the API directly?"**

The answer showed that v1 worked well in the happy path, but trusted the browser too much:

| # | Finding in v1 | Impact |
|---|---|---|
| 1 | Users could edit their own `department_id` | A manager could move into another store and read its staff |
| 2 | IBAN, tax ID and social security number were columns in `users`, readable by managers | Payroll and bank data exposed to every store manager |
| 3 | The approval policy only checked "same department" | Managers could approve their own vacation |
| 4 | Time entries had no approval status. Employees could edit or delete any entry | Hours could change after payroll |
| 5 | `total_hours` was calculated in the browser, and the form never sent it | Every manual entry failed. Had it worked, the browser would have decided paid hours |
| 6 | No rule allowed updating `absence_balances` | "Vacation used" never went up after an approval |
| 7 | `audit_logs` table existed, but nothing wrote to it and nobody could read it | No audit trail |
| 8 | Status and type columns were free text (the enums existed but were unused) | Typos silently broke filters |
| 9 | `end_time > start_time` with `time` columns | Night shifts across midnight impossible |
| 10 | Overlap and absence conflicts were only "flagged" in the UI | Double bookings possible through the API |
| 11 | Sidebar linked to `/dashboard/*/roster` routes that didn't exist | 404s in the main menu |
| 12 | The *Clock In* button had no handler, and there was no logout button | Core features missing in the UI |
| 13 | Stores were a hard-coded list saved into the note field | Reports couldn't group by store |
| 14 | The role was re-fetched on every page change | Slow navigation and flicker |
| 15 | Managers could list their team's documents, including sick notes | Health-related records exposed (GDPR Art. 9) |

## Phase 3 — Rewrite (v2, this repository)

I had everything rewritten from scratch with AI assistance, with the database as the foundation:

1. **Data model first.** Sensitive data was split by audience (personal / payroll / bank). Enums replace free text, and `timestamptz` ranges replace `date + time` pairs.
2. **Security in Postgres.** Table privileges, then RLS, then guard triggers, then server functions, then constraints ([details](03-security.md)).
3. **Business rules in Postgres.** Hours, legal breaks, absence days, balances, conflicts and notifications are computed where nobody can bypass them ([details](04-business-logic.md)).
4. **Tests before UI.** A PGlite test suite runs the real migrations and attacks them as each role. Every v1 finding above has a test named `GAP FIXED`.
5. **Frontend on top.** Same liquid-glass look, rebuilt with React Query, React Hook Form + Zod, shared route constants, lazy-loaded admin screens and accessible components.

Writing the tests surfaced one more subtle issue. Postgres runs `BEFORE` triggers ahead of RLS checks, so validation messages could leak whether someone in *another* store had approved leave. Every guard now checks permission before it validates anything.

## What v2 deliberately does not do

- **No column-level encryption.** Supabase encrypts data at rest. On top of that, access control here is structural: managers can't read payroll or bank tables at all. App-level encryption with key management would be the next step for a production deployment.
- **No labor-cost estimates.** Wages aren't stored, so the reports show hours, not money.
- **No chat.** The inbox carries system notifications (approvals, roster changes), not person-to-person messages.

## Lessons

- **A UI check is a suggestion. A database check is a rule.**
- **Put data together by who may read it, not by what it is about.**
- **Write the attack as a test.** "Manager reads IBAN" is a single test case, and once it exists, nobody can quietly break that rule again.
