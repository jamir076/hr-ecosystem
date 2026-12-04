import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { toFriendlyMessage } from './errors';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local.');
}

// Only the public anon key is used in the browser. What a user can read or
// change is decided by Row Level Security in the database, not by this client.
export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

type Result<T> = { data: T | null; error: PostgrestError | null };

/** Return the data or throw an Error with a message fit for a toast. */
export function unwrap<T>(result: Result<unknown>): T {
  if (result.error) throw new Error(toFriendlyMessage(result.error.message));
  return result.data as T;
}
