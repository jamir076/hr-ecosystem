import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { isAppRole } from '@/lib/roles';
import type { AppRole, ProfileWithRole } from '@/types/models';

interface AuthContextValue {
  session: Session | null;
  userId: string | null;
  profile: ProfileWithRole | null;
  /** null while loading, or when the account is deactivated. */
  role: AppRole | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    // Keep this callback synchronous: Supabase warns against awaiting other
    // auth calls inside it. Data loading reacts to the new session below.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  // Loaded once per login and cached — not refetched on every page change.
  const me = useQuery({
    queryKey: ['me', userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [role, profile] = await Promise.all([
        supabase.rpc('my_role'),
        supabase
          .from('profiles')
          .select('*, department:departments(id, name), user_roles(role)')
          .eq('id', userId!)
          .maybeSingle(),
      ]);
      return {
        role: isAppRole(role.data) ? role.data : null,
        profile: unwrap<ProfileWithRole | null>(profile),
      };
    },
  });

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      userId,
      profile: me.data?.profile ?? null,
      role: me.data?.role ?? null,
      loading: sessionLoading || (Boolean(userId) && me.isLoading),
      signOut: async () => {
        await supabase.auth.signOut();
        queryClient.clear(); // nothing from this user stays in memory
      },
    }),
    [session, userId, me.data, me.isLoading, sessionLoading, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For pages that only render after ProtectedRoute has confirmed a user. */
export function useCurrentUser() {
  const { userId, role, profile } = useAuth();
  if (!userId || !role || !profile) throw new Error('useCurrentUser used outside a protected route');
  return { userId, role, profile };
}
