// Who can see and change what. Each test is a browser request made as a real
// role, run against the real migrations.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { as, createDb, refused, seedCompany } from './harness.mjs';

let db;
let ids;

before(async () => {
  db = await createDb();
  ids = await seedCompany(db);
});

describe('anonymous visitors', () => {
  test('cannot read any table', async () => {
    for (const table of ['profiles', 'employee_bank', 'work_logs', 'departments', 'audit_logs']) {
      const message = await refused(db, null, `select * from public.${table}`);
      assert.match(message, /permission denied/);
    }
  });

  test('cannot call server functions', async () => {
    assert.match(await refused(db, null, `select public.clock_in()`), /permission denied/);
  });
});

describe('profiles', () => {
  test('an employee sees only their own profile', async () => {
    const rows = await as(db, ids.emma, `select id from public.profiles`);
    assert.deepEqual(rows.map((r) => r.id), [ids.emma]);
  });

  test("a manager sees their own store, not other stores", async () => {
    const rows = await as(db, ids.maxManager, `select id from public.profiles order by full_name`);
    assert.deepEqual(new Set(rows.map((r) => r.id)), new Set([ids.emma, ids.maxManager]));
  });

  test('an admin sees everyone', async () => {
    const rows = await as(db, ids.admin, `select id from public.profiles`);
    assert.equal(rows.length, 5);
  });

  test('an employee can edit display details', async () => {
    const rows = await as(db, ids.emma, `update public.profiles set preferred_name = 'Em' where id = $1 returning preferred_name`, [ids.emma]);
    assert.equal(rows[0].preferred_name, 'Em');
  });

  test('an employee cannot change their store or job title', async () => {
    assert.match(
      await refused(db, ids.emma, `update public.profiles set department_id = $2 where id = $1`, [ids.emma, ids.hamburg]),
      /Only an admin/,
    );
    assert.match(
      await refused(db, ids.emma, `update public.profiles set job_title = 'Director' where id = $1`, [ids.emma]),
      /Only an admin/,
    );
  });

  test('GAP FIXED: a manager cannot move into another store to read its staff', async () => {
    assert.match(
      await refused(db, ids.maxManager, `update public.profiles set department_id = $2 where id = $1`, [ids.maxManager, ids.hamburg]),
      /Only an admin/,
    );
    const rows = await as(db, ids.maxManager, `select id from public.profiles where id = $1`, [ids.eric]);
    assert.equal(rows.length, 0);
  });

  test('an admin can change employment details', async () => {
    const rows = await as(db, ids.admin, `update public.profiles set job_title = 'Shift Lead' where id = $1 returning job_title`, [ids.emma]);
    assert.equal(rows[0].job_title, 'Shift Lead');
  });
});

describe('sensitive employee data', () => {
  before(async () => {
    await db.query(`update public.employee_bank set iban = 'DE00123456780000000000', account_holder = 'Emma Employee' where user_id = $1`, [ids.emma]);
    await db.query(`update public.employee_payroll set tax_id = '12345678901', tax_class = 1 where user_id = $1`, [ids.emma]);
    await db.query(`update public.employee_personal set city = 'Berlin' where user_id = $1`, [ids.emma]);
  });

  test('GAP FIXED: a manager cannot read bank, payroll or personal data of their team', async () => {
    for (const table of ['employee_bank', 'employee_payroll', 'employee_personal']) {
      const rows = await as(db, ids.maxManager, `select * from public.${table} where user_id = $1`, [ids.emma]);
      assert.equal(rows.length, 0, `${table} leaked to the manager`);
    }
  });

  test('the employee reads their own bank details', async () => {
    const rows = await as(db, ids.emma, `select iban from public.employee_bank`);
    assert.deepEqual(rows, [{ iban: 'DE00123456780000000000' }]);
  });

  test('an employee can read but not change their payroll data', async () => {
    const read = await as(db, ids.emma, `select tax_class from public.employee_payroll`);
    assert.equal(read[0].tax_class, 1);
    const changed = await as(db, ids.emma, `update public.employee_payroll set tax_class = 3 returning tax_class`);
    assert.equal(changed.length, 0);
  });

  test('invalid IBANs are rejected by the database', async () => {
    assert.match(
      await refused(db, ids.emma, `update public.employee_bank set iban = 'not-an-iban' where user_id = $1`, [ids.emma]),
      /employee_bank_iban_check/,
    );
  });

  test('bank changes are audited without storing the IBAN', async () => {
    await as(db, ids.emma, `update public.employee_bank set bic = 'TESTDEFFXXX' where user_id = $1`, [ids.emma]);
    const { rows } = await db.query(
      `select changed_columns, old_values, new_values from public.audit_logs
       where table_name = 'employee_bank' order by id desc limit 1`,
    );
    assert.deepEqual(rows[0].changed_columns, ['bic']);
    assert.equal(rows[0].old_values, null);
    assert.equal(rows[0].new_values, null);
  });
});

describe('roles', () => {
  test('an employee cannot promote themselves', async () => {
    const rows = await as(db, ids.emma, `update public.user_roles set role = 'admin' where user_id = $1 returning role`, [ids.emma]);
    assert.equal(rows.length, 0);
    const { rows: check } = await db.query(`select role from public.user_roles where user_id = $1`, [ids.emma]);
    assert.equal(check[0].role, 'employee');
  });

  test('an admin cannot change their own role', async () => {
    assert.match(
      await refused(db, ids.admin, `update public.user_roles set role = 'employee' where user_id = $1`, [ids.admin]),
      /your own role/,
    );
  });

  test('the last active admin can never be demoted, not even server-side', async () => {
    await assert.rejects(
      db.query(`update public.user_roles set role = 'employee' where user_id = $1`, [ids.admin]),
      /last active admin/,
    );
  });

  test('role names cannot be invented', async () => {
    assert.match(
      await refused(db, ids.admin, `update public.user_roles set role = 'superuser' where user_id = $1`, [ids.emma]),
      /invalid input value for enum/,
    );
  });

  test('sign-up metadata cannot grant a role', async () => {
    const { rows } = await db.query(
      `insert into auth.users (email, raw_user_meta_data)
       values ('sneaky@example.test', '{"full_name":"Sneaky","role":"admin"}') returning id`,
    );
    const { rows: role } = await db.query(`select role from public.user_roles where user_id = $1`, [rows[0].id]);
    assert.equal(role[0].role, 'employee');
  });
});

describe('deactivation', () => {
  test('a deactivated employee loses access even to their own rows', async () => {
    const tmp = (await db.query(`insert into auth.users (email) values ('leaver@example.test') returning id`)).rows[0].id;
    assert.equal((await as(db, tmp, `select id from public.profiles`)).length, 1);

    await db.query(`update public.profiles set is_active = false where id = $1`, [tmp]);

    assert.equal((await as(db, tmp, `select id from public.profiles`)).length, 0);
    assert.equal((await as(db, tmp, `select * from public.employee_bank`)).length, 0);
    assert.match(await refused(db, tmp, `select public.clock_in()`), /not active/);
  });

  test('an admin cannot deactivate themselves', async () => {
    assert.match(
      await refused(db, ids.admin, `update public.profiles set is_active = false where id = $1`, [ids.admin]),
      /deactivate your own/,
    );
  });
});

describe('audit trail and inbox', () => {
  test('only admins read the audit trail, nobody can edit it', async () => {
    assert.equal((await as(db, ids.emma, `select * from public.audit_logs`)).length, 0);
    assert.ok((await as(db, ids.admin, `select * from public.audit_logs`)).length > 0);
    assert.match(await refused(db, ids.admin, `delete from public.audit_logs`), /permission denied/);
    assert.match(await refused(db, ids.admin, `update public.audit_logs set action = 'DELETE'`), /permission denied/);
  });

  test('notifications cannot be forged from the browser', async () => {
    assert.match(
      await refused(db, ids.emma, `insert into public.notifications (user_id, kind, title) values ($1, 'system', 'Fake')`, [ids.maxManager]),
      /permission denied/,
    );
  });

  test('an employee can mark a notification read but not rewrite it', async () => {
    await db.query(`select private.notify($1, 'system', 'Welcome', null, '/')`, [ids.emma]);
    const read = await as(db, ids.emma, `update public.notifications set read_at = now() returning read_at`);
    assert.ok(read[0].read_at);
    assert.match(await refused(db, ids.emma, `update public.notifications set title = 'Changed'`), /read state/);
  });

  test('nobody reads anyone else’s notifications', async () => {
    assert.equal((await as(db, ids.admin, `select * from public.notifications where user_id = $1`, [ids.emma])).length, 0);
  });
});

describe('internal helpers (audit finding: least privilege)', () => {
  test('server-only helpers cannot be executed from a browser session', async () => {
    assert.match(
      await refused(db, ids.emma, `select private.notify($1, 'system', 'Forged', null, '/')`, [ids.maxManager]),
      /permission denied/,
    );
    assert.match(await refused(db, ids.emma, `select private.ensure_balance($1, 2030)`, [ids.eric]), /permission denied/);
  });

  test('helpers that browsers may run only answer about people the caller may see', async () => {
    assert.match(
      await refused(db, ids.emma, `select private.vacation_days_available($1, 2030, null)`, [ids.eric]),
      /Not allowed/,
    );
    const [dept] = await as(db, ids.emma, `select private.person_department($1) as d`, [ids.eric]);
    assert.equal(dept.d, null);
    const [leave] = await as(db, ids.maxManager, `select private.has_approved_absence($1, now(), now()) as x`, [ids.eric]);
    assert.equal(leave.x, false);
  });

  test('a bank change alerts the employee and every admin', async () => {
    await as(db, ids.eric, `update public.employee_bank set iban = 'DE00999999990000000000' where user_id = $1`, [ids.eric]);
    const { rows } = await db.query(
      `select user_id, title from public.notifications where title in ('Bank details changed', 'Your bank details were changed')`,
    );
    assert.ok(rows.some((r) => r.user_id === ids.eric && r.title === 'Your bank details were changed'));
    assert.ok(rows.some((r) => r.user_id === ids.admin && r.title === 'Bank details changed'));
  });
});

describe('settings', () => {
  test('only admins change settings, and bad values are refused', async () => {
    const rows = await as(db, ids.maxManager, `update public.system_settings set value = '"UTC"' where key = 'timezone' returning key`);
    assert.equal(rows.length, 0);
    assert.match(
      await refused(db, ids.admin, `update public.system_settings set value = '"Mars/Olympus"' where key = 'timezone'`),
      /Unknown timezone/,
    );
    assert.match(
      await refused(db, ids.admin, `update public.system_settings set value = '400' where key = 'default_vacation_days'`),
      /between 0 and 60/,
    );
    const ok = await as(db, ids.admin, `update public.system_settings set value = '28' where key = 'default_vacation_days' returning updated_by`);
    assert.equal(ok[0].updated_by, ids.admin);
  });
});

describe('documents', () => {
  test('a document row needs a real uploaded file', async () => {
    assert.match(
      await refused(
        db, ids.emma,
        `insert into public.documents (user_id, name, document_type, storage_path, size_bytes, mime_type)
         values ($1, 'contract.pdf', 'contract', $2, 1000, 'application/pdf')`,
        [ids.emma, `${ids.emma}/contract.pdf`],
      ),
      /Upload the file/,
    );
  });

  test('files can only be uploaded into your own folder', async () => {
    await as(db, ids.emma, `insert into storage.objects (bucket_id, name) values ('documents', $1 || '/note.pdf')`, [ids.emma]);
    assert.match(
      await refused(db, ids.emma, `insert into storage.objects (bucket_id, name) values ('documents', $1 || '/x.pdf')`, [ids.eric]),
      /row-level security/,
    );
  });

  test('GAP FIXED: managers cannot open employee documents (sick notes are health data)', async () => {
    await as(
      db, ids.emma,
      `insert into public.documents (user_id, name, document_type, storage_path, size_bytes, mime_type)
       values ($1, 'note.pdf', 'sick_note', $2, 2048, 'application/pdf')`,
      [ids.emma, `${ids.emma}/note.pdf`],
    );
    assert.equal((await as(db, ids.maxManager, `select * from public.documents`)).length, 0);
    assert.equal((await as(db, ids.maxManager, `select * from storage.objects`)).length, 0);
    assert.equal((await as(db, ids.admin, `select * from public.documents`)).length, 1);
  });
});
