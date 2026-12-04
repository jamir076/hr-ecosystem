# 3 · Security — who can do what, and how it is enforced

## Three roles

```mermaid
flowchart TB
  A["<b>Admin</b><br/>All stores, all people, settings, payroll data, audit trail"]
  M["<b>Manager</b><br/>Own store: team, rosters, approvals, reports<br/><i>no personal, payroll or bank data</i>"]
  E["<b>Employee</b><br/>Own time, roster, absences, documents, profile"]
  A --> M --> E
```

Managers and admins are also employees. They clock in, request leave and see their own roster like everyone else.

## Five layers of protection

| # | Layer | What it stops |
|---|---|---|
| 1 | **Table privileges** | Anonymous visitors can't touch any table. Logged-in users only get the verbs a table needs: nobody can `DELETE` an absence or `UPDATE` the audit trail, even before RLS runs |
| 2 | **Row Level Security** | Reading or changing rows outside your scope |
| 3 | **Guard triggers** | Changing columns you may not change, even in a row you may edit (for example your own `status` or `department_id`) |
| 4 | **Server functions** | Approvals, clocking and balance bookings happen only through `SECURITY DEFINER` functions that check authority first |
| 5 | **Constraints** | Impossible data: overlaps, negative breaks, invalid IBANs, 20-hour shifts |

## The policy helpers

Every policy uses the same few questions, answered by helper functions in a `private` schema. That schema is **not exposed** through the API, so the browser can't call these helpers directly.

```sql
private.active_uid()           -- my user id, but only while my account is active
private.is_admin()             -- am I an active admin?
private.manages(target uuid)   -- am I a manager, and does target work in my store?
private.can_view_person(target uuid)  -- me, my team (if manager), or anyone (if admin)
```

They run as `SECURITY DEFINER` with `search_path = ''`. "Definer" lets them read `user_roles` without triggering that table's own policies (which would recurse forever). The empty search path blocks search-path hijacking: every name is fully qualified.

**Least privilege, even inside `private`.** Browser sessions may execute only the helpers that policies and guard triggers need. Server-only functions such as `notify()` have no grant at all. The helpers that *are* callable answer only about people the caller is allowed to see, so the protection doesn't depend on the API configuration alone.

## Access matrix

✅ allowed · 👁 read-only · ❌ refused by the database

| Data | Employee (own) | Manager (own store) | Admin |
|---|---|---|---|
| Profile: name, job, store | ✅ display fields only | 👁 | ✅ |
| Role | 👁 | 👁 | ✅ except own role |
| Personal & emergency data | ✅ | ❌ | ✅ |
| Payroll data | 👁 | ❌ | ✅ |
| Bank details | ✅ | ❌ | ✅ |
| Time entries | ✅ until approved | 👁 + adjust before approval | 👁 + adjust |
| Approve time / absences | ❌ | ✅ team only, **never own** | ✅ **never own** |
| Absence requests | ✅ create, edit while pending, withdraw | 👁 | 👁 |
| Leave balance | 👁 | 👁 | ✅ entitlement only |
| Shifts | 👁 published only | ✅ own store only | ✅ |
| Documents & files | ✅ upload, read | ❌ | ✅ |
| Inbox | ✅ own | ✅ own | ✅ own |
| Settings, holidays, stores | 👁 public settings | 👁 public settings | ✅ |
| Audit trail | ❌ | ❌ | 👁 (nobody can edit) |

## How each risk is handled

### A manager tries to read another store's people
`private.manages()` compares the target's store with the **manager's own** `department_id`. The `guard_profiles` trigger blocks non-admins from changing `department_id`, so a manager can't move into another store. *Test: "a manager cannot move into another store to read its staff".*

### A manager tries to read bank or payroll data
That data lives in separate tables whose policies only allow `self` or `admin`. There is no manager clause at all. *Test: "a manager cannot read bank, payroll or personal data of their team".*

### Someone approves their own vacation or hours
`review_absence()` and `review_work_log()` refuse when `owner = caller`, for managers and admins alike. *Tests: "a manager cannot approve their own vacation" and "managers cannot approve their own hours".*

### Someone sends `status = 'approved'` from the browser
The guard triggers on `work_logs` and `absences` reject any status change that comes from a browser session (`current_user = 'authenticated'`). New rows are forced to `submitted` or `pending`, whatever was sent.

### An employee edits hours after payroll approval
The update and delete policies only match rows in `submitted` or `rejected` status. An approved entry is locked. Editing the times of a *clocked* entry turns it into a `manual` one, so the manager sees it was changed by hand.

### Error messages leak information
Postgres runs `BEFORE` triggers *before* the RLS `WITH CHECK`. If a trigger checked "is this person on leave?" first, a manager could probe other stores through error messages. Every guard therefore **checks permission first**, then validates.

### A deactivated employee keeps a valid login token
Policies compare against `private.active_uid()`, which returns `NULL` for inactive accounts. Deactivation removes access to everything, including the person's own rows, on the very next request.

### Sign-up as admin
Public sign-up is disabled (`config.toml`): accounts exist only through invitation. The `invite-user` Edge Function checks the caller's role **through the database using the caller's own token**, and only then uses the service key. The new-user trigger ignores any role in the sign-up metadata.

### Locking out every admin
Admins can't change their own role or deactivate themselves. A trigger refuses to demote the last active admin, even for server-side code.

### Health data (GDPR Art. 9)
Sick leave can't store a reason (a table constraint). Sick notes are documents, and managers have no access to documents or to the storage bucket. A manager sees *that* someone is absent, never *why*.

### The audit trail becomes a copy of sensitive data
For personal, payroll and bank tables the audit trigger runs in `redact` mode. It stores **which columns** changed and who changed them, never the old or new values. Nobody can update or delete audit rows, not even admins.

### A stolen account redirects someone's salary
Changing an IBAN is the classic move after an account takeover. Every change to bank details sends an inbox alert to the employee ("if this wasn't you, contact HR") and to every admin, and lands in the audit trail.

### File uploads
The bucket is private: files are only reachable through 60-second signed links. Uploads must go into `<own-user-id>/…`. Files are limited to PDF, PNG or JPEG and 10 MB, checked in the browser, the bucket and the table. File names are random UUIDs, so user-supplied names never become paths. There is no update policy, so a document can't be silently overwritten.

### Secrets
The browser only ever has the **anon key**, which is public by design: it identifies the project but grants nothing on its own. The **service role key** exists only inside the Edge Function's server environment. The repository contains no keys, only placeholders in `.env.example`. CI runs a secret scanner (gitleaks) on every push.

## Proof

```bash
npm run test:db
```

This runs every migration on a real PostgreSQL engine (PGlite) and executes **60 tests**, each acting as a real employee, manager, admin or anonymous visitor. Tests marked `GAP FIXED` cover the specific weaknesses found in version 1 ([build story](05-build-story.md)). An independent security audit of v2 led to four more hardening steps (least-privilege helper grants, the bank-change alarm, a lock on the last-admin check, store validation on time entries), each with its own test.

Next: [business logic →](04-business-logic.md)
