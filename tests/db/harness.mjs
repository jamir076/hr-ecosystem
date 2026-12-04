// Runs the real migrations inside PGlite (Postgres compiled to WebAssembly),
// so every security rule is tested against a real Postgres engine — no Docker,
// no cloud project, no keys.
//
// Supabase provides a few things a plain Postgres does not have: the API
// roles, auth.users/auth.uid(), the storage schema and the realtime
// publication. The stubs below recreate exactly those pieces.

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

const SUPABASE_STUBS = /* sql */ `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id                 uuid primary key default gen_random_uuid(),
    email              text unique not null,
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid default auth.uid(),
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant select, insert, delete on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;

  create publication supabase_realtime;
`;

export async function createDb() {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(SUPABASE_STUBS);

  const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(join(MIGRATIONS.pathname, file), 'utf8');
    try {
      await db.exec(sql);
    } catch (error) {
      error.message = `${file}: ${error.message}`;
      throw error;
    }
  }
  return db;
}

/**
 * Run a query exactly like a browser request would: as the `authenticated`
 * role with the given user's JWT subject (or as `anon` when userId is null).
 */
export async function as(db, userId, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
    const result = await tx.query(sql, params);
    return result.rows;
  });
}

/** Expect a browser request to be refused. Returns the error message. */
export async function refused(db, userId, sql, params = []) {
  try {
    await as(db, userId, sql, params);
  } catch (error) {
    return error.message;
  }
  throw new Error(`Expected this to be refused, but it succeeded:\n${sql}`);
}

/** Create a login + profile the way an admin invite would (server side). */
export async function createUser(db, { email, name, role = 'employee', departmentId = null, weeklyHours = 40 }) {
  const { rows } = await db.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, jsonb_build_object('full_name', $2::text)) returning id`,
    [email, name],
  );
  const id = rows[0].id;
  await db.query(`update public.profiles set department_id = $2, weekly_hours = $3 where id = $1`, [id, departmentId, weeklyHours]);
  await db.query(`update public.user_roles set role = $2 where user_id = $1`, [id, role]);
  return id;
}

/** Standard cast: two stores, one admin, a manager + employee per store. */
export async function seedCompany(db) {
  const dept = async (name) =>
    (await db.query(`insert into public.departments (name) values ($1) returning id`, [name])).rows[0].id;

  const berlin = await dept('Store Berlin');
  const hamburg = await dept('Store Hamburg');

  const admin = await createUser(db, { email: 'admin@example.test', name: 'Ada Admin', role: 'admin' });
  const maxManager = await createUser(db, { email: 'max@example.test', name: 'Max Manager', role: 'manager', departmentId: berlin });
  const emma = await createUser(db, { email: 'emma@example.test', name: 'Emma Employee', departmentId: berlin });
  const miaManager = await createUser(db, { email: 'mia@example.test', name: 'Mia Manager', role: 'manager', departmentId: hamburg });
  const eric = await createUser(db, { email: 'eric@example.test', name: 'Eric Employee', departmentId: hamburg });

  return { berlin, hamburg, admin, maxManager, emma, miaManager, eric };
}

/** A Monday at least `minDaysAhead` days in the future, as YYYY-MM-DD. */
export function futureMonday(minDaysAhead = 40) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + minDaysAhead);
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** An ISO timestamp `daysAgo` days back at the given UTC hour. */
export function pastAt(daysAgo, hour, minute = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}
