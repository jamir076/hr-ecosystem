import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { PATHS } from '@/components/layout/navigation';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <GlassCard className="max-w-sm text-center">
        <p className="text-5xl font-bold text-primary">404</p>
        <h1 className="mt-2 text-lg font-semibold">Page not found</h1>
        <Button asChild className="mt-6"><Link to={PATHS.dashboard}>Back to dashboard</Link></Button>
      </GlassCard>
    </div>
  );
}
