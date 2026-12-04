import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { PATHS } from '@/components/layout/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { GlassCard } from '@/components/ui/glass-card';
import { Spinner } from '@/components/ui/feedback';

const MIN_LENGTH = 12;

/** Landing page for invitation and password-reset links. */
export function SetPasswordPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <Spinner className="min-h-screen" />;
  if (!session) return <Navigate to={PATHS.login} replace />;

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_LENGTH || password !== confirm) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Password saved. Welcome!');
    navigate(PATHS.dashboard, { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <GlassCard className="w-full max-w-sm p-8">
        <KeyRound className="mx-auto mb-4 h-8 w-8 text-primary" aria-hidden />
        <h1 className="text-center text-xl font-bold">Choose your password</h1>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <Field label="New password" error={tooShort ? `At least ${MIN_LENGTH} characters` : undefined}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label="Repeat password" error={mismatch ? 'Passwords do not match' : undefined}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
          <Button type="submit" className="w-full" loading={busy} disabled={password.length < MIN_LENGTH || password !== confirm}>
            Save password
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
