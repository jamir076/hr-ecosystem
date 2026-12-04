import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { canAccess } from '@/lib/roles';
import type { AppRole } from '@/types/models';
import { Spinner } from '@/components/ui/feedback';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';

interface ProtectedRouteProps {
  children: ReactNode;
  allow?: readonly AppRole[];
}

/**
 * Decides what to *show*. It is not the security boundary — RLS is. A user
 * who bypasses this component still only receives rows the database allows.
 */
export function ProtectedRoute({ children, allow }: ProtectedRouteProps) {
  const { session, role, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Spinner className="min-h-screen" />;
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Signed in, but no active role: the account was deactivated.
  if (!role) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <GlassCard className="max-w-sm text-center">
          <ShieldOff className="mx-auto mb-3 h-8 w-8 text-warning" aria-hidden />
          <h1 className="text-lg font-semibold">Account not active</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account has no active access. Please contact your administrator.
          </p>
          <Button className="mt-5 w-full" variant="outline" onClick={signOut}>Sign out</Button>
        </GlassCard>
      </div>
    );
  }

  if (!canAccess(role, allow)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
