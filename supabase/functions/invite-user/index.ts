// Edge Function: invite a new employee.
//
// Inviting needs the service_role key, which can bypass RLS. That key exists
// only here, on the server, as an environment variable Supabase injects. It is
// never in the repository and never sent to the browser.
//
// Flow: verify the caller's own JWT → confirm they are an active admin →
// validate input → send the invite → assign store, title and role.

import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE_URL = Deno.env.get('SITE_URL') ?? 'http://localhost:8080';
const ROLES = ['employee', 'manager', 'admin'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const cors = {
  'Access-Control-Allow-Origin': SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

interface InviteBody {
  email: string;
  fullName: string;
  role: (typeof ROLES)[number];
  departmentId: string | null;
  jobTitle: string | null;
}

function parseBody(raw: unknown): InviteBody | string {
  if (typeof raw !== 'object' || raw === null) return 'Invalid request';
  const b = raw as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const fullName = typeof b.fullName === 'string' ? b.fullName.trim() : '';
  const jobTitle = typeof b.jobTitle === 'string' && b.jobTitle.trim() ? b.jobTitle.trim() : null;
  const departmentId = typeof b.departmentId === 'string' && b.departmentId ? b.departmentId : null;

  if (!EMAIL.test(email) || email.length > 254) return 'Enter a valid e-mail';
  if (fullName.length < 2 || fullName.length > 120) return 'Enter the full name';
  if (!ROLES.includes(b.role as InviteBody['role'])) return 'Unknown role';
  if (departmentId && !UUID.test(departmentId)) return 'Unknown store';
  if (jobTitle && jobTitle.length > 80) return 'Job title is too long';

  return { email, fullName, role: b.role as InviteBody['role'], departmentId, jobTitle };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json(401, { error: 'Not signed in' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1. Ask the database who the caller is, using THEIR token (RLS applies).
  const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: callerRole, error: roleError } = await asCaller.rpc('my_role');
  if (roleError || callerRole !== 'admin') return json(403, { error: 'Only admins can invite employees' });

  // 2. Validate.
  const body = parseBody(await req.json().catch(() => null));
  if (typeof body === 'string') return json(400, { error: body });

  // 3. Privileged work, server-side only.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(body.email, {
    data: { full_name: body.fullName },
    redirectTo: `${SITE_URL}/set-password`,
  });
  if (inviteError || !invited.user) return json(400, { error: inviteError?.message ?? 'Could not send the invitation' });

  // The on_auth_user_created trigger has already created the profile with the
  // lowest role. Assign the details the admin chose.
  const userId = invited.user.id;
  const { error: profileError } = await admin
    .from('profiles')
    .update({ department_id: body.departmentId, job_title: body.jobTitle })
    .eq('id', userId);
  if (profileError) return json(400, { error: profileError.message });

  if (body.role !== 'employee') {
    const { error } = await admin.from('user_roles').update({ role: body.role }).eq('user_id', userId);
    if (error) return json(400, { error: error.message });
  }

  return json(200, { userId });
});
