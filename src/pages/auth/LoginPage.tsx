import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Clock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { PATHS } from '@/components/layout/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { GlassCard } from '@/components/ui/glass-card';

/**
 * Sign-up is disabled (supabase/config.toml): accounts exist only through an
 * admin invitation. The same neutral message is shown for every failed login,
 * so the form never reveals which e-mail addresses have accounts.
 */
export function LoginPage() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'login' | 'reset'>('login');

  if (!loading && session) {
    const from = (location.state as { from?: string } | null)?.from;
    // Only same-app paths: "//evil.example" would be an off-site redirect.
    const safe = from && from.startsWith('/') && !from.startsWith('//') ? from : PATHS.dashboard;
    return <Navigate to={safe} replace />;
  }

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) toast.error('E-mail or password is incorrect.');
  };

  const onReset = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${PATHS.setPassword}` });
    setBusy(false);
    toast.success('If an account exists for this address, a reset link is on its way.');
    setMode('login');
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <GlassCard glow className="w-full max-w-sm p-8">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
            <Clock className="h-7 w-7" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">HR Ecosystem</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'login' ? 'Sign in to your workspace' : 'We will e-mail you a reset link'}
          </p>
        </div>

        <form onSubmit={mode === 'login' ? onLogin : onReset} className="space-y-4">
          <Field label="E-mail">
            {(p) => <Input {...p} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          {mode === 'login' && (
            <Field label="Password">
              {(p) => (
                <Input {...p} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              )}
            </Field>
          )}
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            {mode === 'login' ? 'Sign in' : <><Mail /> Send reset link</>}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'reset' : 'login')}
          className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-primary"
        >
          {mode === 'login' ? 'Forgot your password?' : 'Back to sign in'}
        </button>
      </GlassCard>
    </div>
  );
}
