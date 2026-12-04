import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { GlassCard } from './glass-card';

// ---------------------------------------------------------------------------
// Pills & status
// ---------------------------------------------------------------------------
const PILL_TONES = {
  neutral: 'bg-black/40 text-foreground/90 border-white/[0.08]',
  primary: 'bg-primary/90 text-white border-transparent',
  soft: 'bg-primary/15 text-primary border-primary/25',
  success: 'bg-success/10 text-success border-success/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  danger: 'bg-danger/90 text-white border-transparent',
} as const;

export type PillTone = keyof typeof PILL_TONES;

export function Badge({ tone = 'neutral', children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold', PILL_TONES[tone], className)}>
      {children}
    </span>
  );
}

/** One place that maps every workflow status to a colour and a label. */
const STATUS: Record<string, { tone: PillTone; label: string }> = {
  open: { tone: 'primary', label: 'Running' },
  submitted: { tone: 'warning', label: 'Pending' },
  pending: { tone: 'neutral', label: 'Pending' },
  approved: { tone: 'primary', label: 'Approved' },
  rejected: { tone: 'danger', label: 'Rejected' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  draft: { tone: 'neutral', label: 'Draft' },
  published: { tone: 'primary', label: 'Published' },
};

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS[status] ?? { tone: 'neutral' as const, label: status };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}

// ---------------------------------------------------------------------------
// Page headers
// ---------------------------------------------------------------------------

/** Centered hero title used by dashboards and team pages: "Title / A • B". */
export function PageHero({ title, subtitle, actions }: { title: string; subtitle?: (string | null | undefined)[]; actions?: ReactNode }) {
  const parts = (subtitle ?? []).filter(Boolean);
  return (
    <div className="mb-8 text-center">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {parts.length > 0 && <p className="mt-2 text-muted-foreground">{parts.join(' • ')}</p>}
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

/** Left-aligned title with icon and actions on the right (self-service pages). */
export function PageHeader({ title, icon: Icon, description, actions }: {
  title: string;
  icon?: LucideIcon;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
          {Icon && <Icon className="h-7 w-7 text-primary" aria-hidden />}
          {title}
        </h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stat cards — centered, round icon, coloured number, pill underneath
// ---------------------------------------------------------------------------
const TONE = {
  primary: { icon: 'bg-primary/15 text-primary', value: 'text-foreground' },
  accent: { icon: 'bg-accent/15 text-accent', value: 'text-accent' },
  success: { icon: 'bg-success/15 text-success', value: 'text-success' },
  warning: { icon: 'bg-warning/15 text-warning', value: 'text-warning' },
  danger: { icon: 'bg-danger/15 text-danger', value: 'text-danger' },
} as const;

export type StatTone = keyof typeof TONE;

export function StatCard({ icon: Icon, label, value, badge, badgeTone = 'neutral', tone = 'primary', featured = false, children }: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  badge?: ReactNode;
  badgeTone?: PillTone;
  tone?: StatTone;
  /** The first card of a row: gradient icon and a soft glow, as in v1. */
  featured?: boolean;
  children?: ReactNode;
}) {
  return (
    <GlassCard className={cn('flex flex-col items-center px-4 py-7 text-center', featured && 'shadow-[0_0_40px_-12px_hsl(var(--primary)/0.45)]')}>
      <div className={cn('flex h-14 w-14 items-center justify-center rounded-full', featured ? 'brand-gradient text-white' : TONE[tone].icon)}>
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <p className={cn('mt-4 text-3xl font-bold tabular-nums', featured ? 'text-foreground' : TONE[tone].value)}>{value}</p>
      <p className="mt-1 text-sm text-foreground/80">{label}</p>
      {badge != null && <Badge tone={badgeTone} className="mt-3">{badge}</Badge>}
      {children && <div className="mt-3 w-full">{children}</div>}
    </GlassCard>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

// ---------------------------------------------------------------------------
// Section card with title row
// ---------------------------------------------------------------------------
export function Section({ title, icon: Icon, actions, children, className }: {
  title: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <GlassCard className={cn('p-5 sm:p-7', className)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold sm:text-xl">
          {Icon && <Icon className="h-5 w-5 text-primary" aria-hidden />}
          {title}
        </h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </GlassCard>
  );
}

// ---------------------------------------------------------------------------
// Avatars, progress, tabs, table
// ---------------------------------------------------------------------------
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  return (
    <div
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        'bg-gradient-to-br from-primary to-accent',
        size === 'md' ? 'h-14 w-14 text-lg' : 'h-9 w-9 text-sm',
      )}
    >
      {initials(name)}
    </div>
  );
}

export function Progress({ value, max, label, tone = 'primary' }: { value: number; max: number; label?: string; tone?: 'primary' | 'warning' | 'success' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const bar = { primary: 'bg-primary', warning: 'bg-warning', success: 'bg-success' }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cn('h-full rounded-full transition-all', bar)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Full-width segmented tab bar, as in v1. */
export function Tabs<T extends string>({ value, onChange, tabs }: {
  value: T;
  onChange: (value: T) => void;
  tabs: readonly { value: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className="mb-6 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-white/[0.04] p-1">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          type="button"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            'rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
            value === tab.value ? 'bg-black/60 text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {tab.label}
          {tab.count ? <span className="ml-2 rounded-full bg-danger/90 px-1.5 py-0.5 text-[11px] font-bold text-white">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Responsive table: scrolls horizontally inside its card on small screens. */
export function Table({ head, children }: { head: readonly string[]; children: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:-mx-7 sm:px-7">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead>
          <tr className="border-b border-white/[0.06] text-xs uppercase tracking-wide text-muted-foreground">
            {head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-medium first:pl-0 last:pr-0">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.04] [&_td]:px-3 [&_td]:py-3.5 [&_td:first-child]:pl-0 [&_td:last-child]:pr-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}
