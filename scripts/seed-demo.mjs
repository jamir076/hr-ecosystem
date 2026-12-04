// Creates fictional demo accounts in a LOCAL Supabase instance, for
// screenshots and trying the app. Never point this at production.
//
//   SUPABASE_URL=http://127.0.0.1:54321 \
//   SUPABASE_SERVICE_ROLE_KEY=<from `supabase status`> \
//   DEMO_PASSWORD=<choose one> \
//   node scripts/seed-demo.mjs

import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_PASSWORD } = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DEMO_PASSWORD) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD first.');
  process.exit(1);
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(SUPABASE_URL)) {
  console.error('Refusing to seed a non-local project.');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const PEOPLE = [
  { email: 'admin@demo.test', name: 'Alex Admin', role: 'admin', store: null, title: 'HR Lead' },
  { email: 'mara@demo.test', name: 'Mara Manager', role: 'manager', store: 'Store Berlin Mitte', title: 'Store Manager' },
  { email: 'jonas@demo.test', name: 'Jonas Beispiel', role: 'employee', store: 'Store Berlin Mitte', title: 'Salesperson' },
  { email: 'lena@demo.test', name: 'Lena Muster', role: 'employee', store: 'Store Berlin Mitte', title: 'Salesperson' },
  { email: 'tom@demo.test', name: 'Tom Demo', role: 'manager', store: 'Store Hamburg Altona', title: 'Store Manager' },
  { email: 'sara@demo.test', name: 'Sara Probe', role: 'employee', store: 'Store Hamburg Altona', title: 'Cashier' },
];

const { data: stores, error: storeError } = await db.from('departments').select('id, name');
if (storeError) throw storeError;
const storeId = (name) => stores.find((s) => s.name === name)?.id ?? null;

for (const p of PEOPLE) {
  const { data, error } = await db.auth.admin.createUser({
    email: p.email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: p.name },
  });
  if (error) {
    console.warn(`skip ${p.email}: ${error.message}`);
    continue;
  }
  const id = data.user.id;
  await db.from('profiles').update({ department_id: storeId(p.store), job_title: p.title, contract_type: 'full_time', weekly_hours: 40 }).eq('id', id);
  await db.from('user_roles').update({ role: p.role }).eq('user_id', id);
  console.log(`created ${p.role.padEnd(8)} ${p.email}`);
}

console.log('Done. Sign in with any demo e-mail and DEMO_PASSWORD.');
