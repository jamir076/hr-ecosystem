// Business rules: time tracking, absences, rosters, reports.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, as, createDb, futureMonday, pastAt, refused, seedCompany } from './harness.mjs';

let db;
let ids;

before(async () => {
  db = await createDb();
  ids = await seedCompany(db);
});

const insertLog = (user, clockIn, clockOut, breakMinutes = 0, extra = '') =>
  as(
    db, user,
    `insert into public.work_logs (user_id, clock_in, clock_out, break_minutes ${extra ? ', status' : ''})
     values ($1, $2, $3, $4 ${extra ? `, '${extra}'` : ''}) returning *`,
    [user, clockIn, clockOut, breakMinutes],
  );

describe('time tracking', () => {
  test('net hours are calculated by the database', async () => {
    const [log] = await insertLog(ids.emma, pastAt(10, 8), pastAt(10, 12), 0);
    assert.equal(log.net_minutes, 240);
    assert.equal(log.status, 'submitted');
    assert.equal(log.source, 'manual');
  });

  test('statutory breaks are deducted automatically (ArbZG §4)', async () => {
    const [eight] = await insertLog(ids.emma, pastAt(9, 8), pastAt(9, 16), 0);
    assert.equal(eight.break_minutes, 30);
    assert.equal(eight.net_minutes, 450);

    const [ten] = await insertLog(ids.emma, pastAt(8, 7), pastAt(8, 17), 10);
    assert.equal(ten.break_minutes, 45);

    const [longBreak] = await insertLog(ids.emma, pastAt(7, 8), pastAt(7, 16), 60);
    assert.equal(longBreak.break_minutes, 60, 'a longer break than required is kept');
  });

  test('GAP FIXED: the browser cannot create an approved entry', async () => {
    const [log] = await insertLog(ids.emma, pastAt(6, 8), pastAt(6, 12), 0, 'approved');
    assert.equal(log.status, 'submitted');
  });

  test('overlapping entries are rejected', async () => {
    assert.match(
      await refused(db, ids.emma,
        `insert into public.work_logs (user_id, clock_in, clock_out) values ($1, $2, $3)`,
        [ids.emma, pastAt(10, 11), pastAt(10, 13)]),
      /work_logs_no_overlap/,
    );
  });

  test('night shifts across midnight are possible', async () => {
    const [night] = await insertLog(ids.emma, pastAt(5, 22), pastAt(4, 5), 0);
    assert.equal(night.net_minutes, 390); // 7 h − 30 min statutory break
  });

  test('entries in the future and entries over 16 h are rejected', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    assert.match(
      await refused(db, ids.emma, `insert into public.work_logs (user_id, clock_in, clock_out) values ($1, now(), $2)`, [ids.emma, tomorrow]),
      /future/,
    );
    assert.match(
      await refused(db, ids.emma, `insert into public.work_logs (user_id, clock_in, clock_out) values ($1, $2, $3)`, [ids.emma, pastAt(20, 0), pastAt(19, 2)]),
      /work_logs_max_16h/,
    );
  });

  test('nobody can log time for someone else', async () => {
    assert.match(
      await refused(db, ids.maxManager, `insert into public.work_logs (user_id, clock_in, clock_out) values ($1, $2, $3)`, [ids.emma, pastAt(15, 8), pastAt(15, 9)]),
      /your own time/,
    );
  });

  test('clock in and out with the server clock', async () => {
    const [open] = await as(db, ids.eric, `select * from public.clock_in()`);
    assert.equal(open.status, 'open');
    assert.match(await refused(db, ids.eric, `select public.clock_in()`), /already clocked in/);

    const [closed] = await as(db, ids.eric, `select * from public.clock_out(0)`);
    assert.equal(closed.status, 'submitted');
    assert.equal(closed.source, 'clock');
    assert.match(await refused(db, ids.eric, `select public.clock_out()`), /not clocked in/);
  });

  test('editing clocked times turns the entry into a visible manual correction', async () => {
    const [log] = await as(db, ids.eric, `select * from public.work_logs where source = 'clock'`);
    const [edited] = await as(db, ids.eric,
      `update public.work_logs set clock_in = clock_in - interval '1 hour' where id = $1 returning source`, [log.id]);
    assert.equal(edited.source, 'manual');
  });

  test('GAP FIXED: approval goes through the workflow, never a plain update', async () => {
    const [log] = await insertLog(ids.emma, pastAt(3, 8), pastAt(3, 12));
    assert.match(
      await refused(db, ids.emma, `update public.work_logs set status = 'approved' where id = $1`, [log.id]),
      /approval workflow/,
    );
    assert.match(
      await refused(db, ids.maxManager, `update public.work_logs set status = 'approved' where id = $1`, [log.id]),
      /approval workflow/,
    );
  });

  test('a manager approves a team entry, which then locks it', async () => {
    const [log] = await insertLog(ids.emma, pastAt(2, 8), pastAt(2, 12));
    const [reviewed] = await as(db, ids.maxManager, `select * from public.review_work_log($1, true)`, [log.id]);
    assert.equal(reviewed.status, 'approved');
    assert.equal(reviewed.reviewed_by, ids.maxManager);

    const edit = await as(db, ids.emma, `update public.work_logs set note = 'changed' where id = $1 returning id`, [log.id]);
    assert.equal(edit.length, 0, 'approved entries are locked');
    const del = await as(db, ids.emma, `delete from public.work_logs where id = $1 returning id`, [log.id]);
    assert.equal(del.length, 0);

    const [note] = await as(db, ids.emma, `select title from public.notifications where kind = 'time' order by created_at desc limit 1`);
    assert.equal(note.title, 'Time entry approved');
  });

  test('a rejection needs a reason, and fixing the entry resubmits it', async () => {
    const [log] = await insertLog(ids.emma, pastAt(1, 8), pastAt(1, 12));
    assert.match(await refused(db, ids.maxManager, `select public.review_work_log($1, false)`, [log.id]), /reason/);

    await as(db, ids.maxManager, `select public.review_work_log($1, false, 'Wrong store')`, [log.id]);
    const [fixed] = await as(db, ids.emma,
      `update public.work_logs set note = 'Corrected' where id = $1 returning status, reviewed_by`, [log.id]);
    assert.equal(fixed.status, 'submitted');
    assert.equal(fixed.reviewed_by, null);
  });

  test('managers cannot approve their own hours or another store’s hours', async () => {
    const [own] = await insertLog(ids.maxManager, pastAt(3, 8), pastAt(3, 12));
    assert.match(await refused(db, ids.maxManager, `select public.review_work_log($1, true)`, [own.id]), /your own/);

    const [ericLog] = await insertLog(ids.eric, pastAt(12, 8), pastAt(12, 12));
    assert.match(await refused(db, ids.maxManager, `select public.review_work_log($1, true)`, [ericLog.id]), /not found/);
  });
});

describe('absences', () => {
  const monday = futureMonday();
  const friday = addDays(monday, 4);

  test('days are counted by the database, excluding weekends', async () => {
    const [req] = await as(db, ids.emma,
      `insert into public.absences (user_id, type, start_date, end_date, days, status)
       values ($1, 'vacation', $2, $3, 1, 'approved') returning days, status`,
      [ids.emma, monday, addDays(monday, 6)]);
    assert.equal(req.days, 5, 'Mon–Sun is five working days, whatever the browser sent');
    assert.equal(req.status, 'pending', 'the browser cannot pre-approve');
  });

  test('public holidays are not counted', async () => {
    await db.query(`insert into public.public_holidays values ($1, 'Test holiday')`, [addDays(monday, 14)]);
    const [req] = await as(db, ids.eric,
      `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'vacation', $2, $3) returning days`,
      [ids.eric, addDays(monday, 14), addDays(monday, 18)]);
    assert.equal(req.days, 4);
  });

  test('overlapping requests are rejected', async () => {
    assert.match(
      await refused(db, ids.emma,
        `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'unpaid_vacation', $2, $2)`,
        [ids.emma, addDays(monday, 2)]),
      /absences_no_overlap/,
    );
  });

  test('vacation cannot exceed the remaining balance (pending requests count)', async () => {
    // 25 days entitlement, 5 already pending → 20 left; 5 weeks = 25 days.
    assert.match(
      await refused(db, ids.emma,
        `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'vacation', $2, $3)`,
        [ids.emma, addDays(monday, 7), addDays(monday, 7 + 32)]),
      /Not enough vacation days left \(20 available/,
    );
  });

  test('vacation cannot start in the past', async () => {
    assert.match(
      await refused(db, ids.emma,
        `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'vacation', current_date - 3, current_date - 1)`,
        [ids.emma]),
      /today or later/,
    );
  });

  test('sick leave never stores a reason (health data)', async () => {
    assert.match(
      await refused(db, ids.emma,
        `insert into public.absences (user_id, type, start_date, end_date, reason) values ($1, 'sick', current_date, current_date, 'flu')`,
        [ids.emma]),
      /absences_sick_no_reason/,
    );
  });

  test('GAP FIXED: a manager cannot approve their own vacation', async () => {
    const [own] = await as(db, ids.maxManager,
      `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'vacation', $2, $3) returning id`,
      [ids.maxManager, monday, friday]);
    assert.match(await refused(db, ids.maxManager, `select public.review_absence($1, true)`, [own.id]), /your own request/);

    // An admin can decide it instead.
    const [decided] = await as(db, ids.admin, `select status from public.review_absence($1, true)`, [own.id]);
    assert.equal(decided.status, 'approved');
  });

  test('GAP FIXED: approval books the days into the balance', async () => {
    const [req] = await as(db, ids.emma, `select id from public.absences where user_id = $1 and type = 'vacation'`, [ids.emma]);
    await as(db, ids.maxManager, `select public.review_absence($1, true)`, [req.id]);

    const [balance] = await as(db, ids.emma, `select vacation_days_total, vacation_days_used from public.absence_balances`);
    assert.deepEqual(balance, { vacation_days_total: 25, vacation_days_used: 5 });

    assert.match(
      await refused(db, ids.admin, `update public.absence_balances set vacation_days_used = 0 where user_id = $1`, [ids.emma]),
      /counted automatically/,
    );
  });

  test('cancelling a future approved absence gives the days back', async () => {
    const [req] = await as(db, ids.emma, `select id from public.absences where user_id = $1 and type = 'vacation'`, [ids.emma]);
    await as(db, ids.emma, `select public.cancel_absence($1)`, [req.id]);
    const [balance] = await as(db, ids.emma, `select vacation_days_used from public.absence_balances`);
    assert.equal(balance.vacation_days_used, 0);
  });
});

describe('rosters', () => {
  const day = addDays(futureMonday(), 21);
  const at = (hour) => `${day}T${String(hour).padStart(2, '0')}:00:00+01:00`;

  test('a manager plans shifts in their own store only', async () => {
    await as(db, ids.maxManager,
      `insert into public.shifts (user_id, department_id, starts_at, ends_at) values ($1, $2, $3, $4)`,
      [ids.emma, ids.berlin, at(8), at(16)]);

    assert.match(
      await refused(db, ids.maxManager,
        `insert into public.shifts (user_id, department_id, starts_at, ends_at) values ($1, $2, $3, $4)`,
        [ids.eric, ids.hamburg, at(8), at(16)]),
      /own store/,
    );
    assert.match(
      await refused(db, ids.maxManager,
        `insert into public.shifts (user_id, department_id, starts_at, ends_at) values ($1, $2, $3, $4)`,
        [ids.emma, ids.hamburg, at(17), at(20)]),
      /own store/,
    );
  });

  test('double-booking the same person is impossible', async () => {
    assert.match(
      await refused(db, ids.maxManager,
        `insert into public.shifts (user_id, department_id, starts_at, ends_at) values ($1, $2, $3, $4)`,
        [ids.emma, ids.berlin, at(12), at(18)]),
      /shifts_no_overlap/,
    );
  });

  test('employees do not see drafts, and are notified on publish', async () => {
    assert.equal((await as(db, ids.emma, `select * from public.shifts`)).length, 0);

    await as(db, ids.maxManager, `update public.shifts set status = 'published' where user_id = $1`, [ids.emma]);

    assert.equal((await as(db, ids.emma, `select * from public.shifts`)).length, 1);
    const [note] = await as(db, ids.emma, `select title from public.notifications where kind = 'shift'`);
    assert.equal(note.title, 'New shift');
  });

  test('approving leave cancels shifts in that period and tells the employee', async () => {
    const [req] = await as(db, ids.emma,
      `insert into public.absences (user_id, type, start_date, end_date) values ($1, 'vacation', $2, $2) returning id`,
      [ids.emma, day]);
    await as(db, ids.maxManager, `select public.review_absence($1, true)`, [req.id]);

    const [shift] = await as(db, ids.emma, `select status from public.shifts`);
    assert.equal(shift.status, 'cancelled');
    const titles = (await as(db, ids.emma, `select title from public.notifications`)).map((n) => n.title);
    assert.ok(titles.includes('Shift cancelled'));
  });

  test('nobody can be scheduled on a day of approved leave', async () => {
    assert.match(
      await refused(db, ids.maxManager,
        `insert into public.shifts (user_id, department_id, starts_at, ends_at) values ($1, $2, $3, $4)`,
        [ids.emma, ids.berlin, at(9), at(13)]),
      /approved leave/,
    );
  });
});

describe('reports', () => {
  test('one report function, scoped by RLS to what the caller may see', async () => {
    const from = pastAt(30, 0).slice(0, 10);
    const to = new Date().toISOString().slice(0, 10);

    const manager = await as(db, ids.maxManager, `select * from public.hours_report($1, $2)`, [from, to]);
    assert.deepEqual(new Set(manager.map((r) => r.user_id)), new Set([ids.emma, ids.maxManager]));

    const employee = await as(db, ids.emma, `select * from public.hours_report($1, $2)`, [from, to]);
    assert.deepEqual(employee.map((r) => r.user_id), [ids.emma]);
    assert.ok(employee[0].approved_minutes > 0);

    const admin = await as(db, ids.admin, `select * from public.hours_report($1, $2)`, [from, to]);
    assert.ok(admin.length >= 5);
  });
});
