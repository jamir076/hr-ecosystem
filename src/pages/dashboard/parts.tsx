import { useEffect, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { format } from 'date-fns';
import { GlassCard } from '@/components/ui/glass-card';
import { cn } from '@/lib/utils';

/** Dashboard action tile: round icon, title, subtitle, one action (v1 layout). */
export function ActionCard({ icon: Icon, title, subtitle, tone = 'primary', featured = false, children }: {
  icon: LucideIcon;
  title: string;
  subtitle: ReactNode;
  tone?: 'primary' | 'accent' | 'success' | 'warning';
  featured?: boolean;
  children?: ReactNode;
}) {
  const tones = {
    primary: 'bg-primary/15 text-primary',
    accent: 'bg-accent/15 text-accent',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
  };
  return (
    <GlassCard className={cn('flex flex-col items-center px-5 py-7 text-center', featured && 'shadow-[0_0_40px_-12px_hsl(var(--primary)/0.45)]')}>
      <div className={cn('flex h-14 w-14 items-center justify-center rounded-full', featured ? 'brand-gradient text-white' : tones[tone])}>
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <p className="mt-4 text-lg font-semibold">{title}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
      {children && <div className="mt-5 w-full">{children}</div>}
    </GlassCard>
  );
}

/** Small metric box used inside sections ("0.0h Today"). */
export function Metric({ value, label, tone = 'default' }: { value: ReactNode; label: string; tone?: 'default' | 'primary' | 'accent' | 'success' | 'warning' | 'danger' }) {
  const colour = {
    default: 'text-foreground',
    primary: 'text-primary',
    accent: 'text-accent',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-danger',
  }[tone];
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-4 text-center">
      <p className={cn('text-2xl font-bold tabular-nums', colour)}>{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/** "04/12/2026 • 10:30:22", ticking every second. */
export function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <time dateTime={now.toISOString()}>{format(now, 'dd/MM/yyyy')} • <span className="tabular-nums">{format(now, 'HH:mm:ss')}</span></time>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-muted-foreground">{children}</p>;
}
