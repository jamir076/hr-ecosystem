import { useState } from 'react';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { BarChart3, CalendarDays, Clock, Download, TrendingUp } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useHoursReport } from '@/features/admin';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHero, Section, StatCard, StatGrid, Table } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { formatMinutes, isoDate } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { HoursReportRow } from '@/types/models';

/** Escape a CSV cell, and neutralise spreadsheet formulas (CSV injection). */
function csvCell(value: string | number | null) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(rows: HoursReportRow[], from: string, to: string) {
  const header = ['Name', 'Store', 'Contracted h', 'Approved h', 'Pending h', 'Overtime h', 'Absence days'];
  const hours = (m: number) => (m / 60).toFixed(2);
  const lines = rows.map((r) =>
    [r.full_name, r.department_name, hours(r.contracted_minutes), hours(r.approved_minutes), hours(r.pending_minutes), hours(r.overtime_minutes), r.absence_days]
      .map(csvCell)
      .join(','),
  );
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `hours_${from}_${to}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { role, profile } = useCurrentUser();
  const [from, setFrom] = useState(() => isoDate(startOfMonth(new Date())));
  const [to, setTo] = useState(() => isoDate(endOfMonth(new Date())));
  const report = useHoursReport(from, to);
  const rows = report.data ?? [];

  const total = (key: keyof HoursReportRow) => rows.reduce((s, r) => s + (r[key] as number), 0);

  return (
    <>
      <PageHero
        title={role === 'admin' ? 'System Reports' : 'Department Reports'}
        subtitle={[role === 'admin' ? 'All Departments' : profile.department?.name, 'Hours, Overtime & Absences']}
      />

      <StatGrid>
        <StatCard featured icon={Clock} label="Approved Hours" value={formatMinutes(total('approved_minutes'))} badge="Selected period" />
        <StatCard icon={BarChart3} label="Still to Approve" value={formatMinutes(total('pending_minutes'))} tone="warning" badge="Submitted" />
        <StatCard icon={TrendingUp} label="Overtime Balance" value={formatMinutes(total('overtime_minutes'))} tone="accent" badge="vs. contract" />
        <StatCard icon={CalendarDays} label="Absence Days" value={total('absence_days')} tone="success" badge="Approved" />
      </StatGrid>

      <GlassCard className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="From">{(p) => <Input {...p} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Until">{(p) => <Input {...p} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}</Field>
        <Button className="sm:ml-auto" disabled={rows.length === 0} onClick={() => downloadCsv(rows, from, to)}>
          <Download /> Export CSV
        </Button>
      </GlassCard>

      <Section title="Hours per Employee" icon={BarChart3}>
        <QueryState isLoading={report.isLoading} error={report.error}>
          {rows.length ? (
            <Table head={['Employee', 'Store', 'Contracted', 'Approved', 'Pending', 'Overtime', 'Absent']}>
              {rows.map((r) => (
                <tr key={r.user_id}>
                  <td className="font-medium">{r.full_name}</td>
                  <td>{r.department_name ?? '—'}</td>
                  <td className="tabular-nums">{formatMinutes(r.contracted_minutes)}</td>
                  <td className="tabular-nums">{formatMinutes(r.approved_minutes)}</td>
                  <td className="tabular-nums text-warning">{r.pending_minutes ? formatMinutes(r.pending_minutes) : '—'}</td>
                  <td className={cn('tabular-nums font-medium', r.overtime_minutes < 0 ? 'text-danger' : 'text-success')}>
                    {formatMinutes(r.overtime_minutes)}
                  </td>
                  <td className="tabular-nums">{r.absence_days}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No data for this period" />
          )}
        </QueryState>
        <p className="mt-4 text-xs text-muted-foreground">
          Period {format(new Date(from), 'd MMM')} – {format(new Date(to), 'd MMM yyyy')}. Contracted time = weekly hours × working days ÷ 5.
        </p>
      </Section>
    </>
  );
}
