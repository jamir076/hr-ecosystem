import { useState } from 'react';
import { addDays, endOfMonth, format, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Users } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useEntriesToReview, useLiveSessions, useReviewEntry, useWorkLogsInRange } from '@/features/time';
import { ABSENCE_LABEL, useRequestsToReview, useReviewAbsence } from '@/features/absences';
import { useHoursReport } from '@/features/admin';
import { ReviewButtons } from '@/components/ReviewButtons';
import { Avatar, Badge, PageHero, Section, StatCard, StatGrid, Tabs } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { formatMinutes, isoDate } from '@/lib/time';

/**
 * Time Management: approve hours and leave. Your own entries never appear
 * here, and the database refuses self-approval even through the API.
 */
export function ApprovalsPage() {
  const { userId, role, profile } = useCurrentUser();
  const [tab, setTab] = useState<'time' | 'absences'>('time');
  const entries = useEntriesToReview(userId);
  const requests = useRequestsToReview(userId);
  const reviewEntry = useReviewEntry();
  const reviewAbsence = useReviewAbsence();

  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const weekLogs = useWorkLogsInRange(weekStart.toISOString(), addDays(weekStart, 7).toISOString()).data ?? [];
  const month = useHoursReport(isoDate(startOfMonth(today)), isoDate(endOfMonth(today))).data ?? [];
  const live = useLiveSessions().data ?? [];

  const approvedWeek = weekLogs.filter((l) => l.status === 'approved').reduce((s, l) => s + (l.net_minutes ?? 0), 0);
  const overtime = month.reduce((s, r) => s + r.overtime_minutes, 0);

  return (
    <>
      <PageHero
        title="Time Management"
        subtitle={[role === 'manager' ? profile.department?.name ?? 'No store' : 'All Departments', 'Approvals & Overtime']}
      />

      <StatGrid>
        <StatCard featured icon={Clock} value={`${(approvedWeek / 60).toFixed(1)}h`} label="Approved This Week" badge={`${entries.data?.length ?? 0} waiting`} />
        <StatCard icon={AlertTriangle} tone="warning" value={formatMinutes(overtime)} label="Overtime This Month" badge={overtime > 0 ? 'Above contract' : 'Within contract'} badgeTone={overtime > 0 ? 'danger' : 'success'} />
        <StatCard icon={CalendarDays} tone="success" value={requests.data?.length ?? 0} label="Leave Requests" badge="Pending" />
        <StatCard icon={Users} tone="accent" value={live.length} label="Working Now" badge="Live" />
      </StatGrid>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'time', label: 'Time Entries', count: entries.data?.length },
          { value: 'absences', label: 'Absence Requests', count: requests.data?.length },
        ]}
      />

      {tab === 'time' ? (
        <Section title="Time entries to approve" icon={Clock}>
          <QueryState isLoading={entries.isLoading} error={entries.error}>
            {entries.data?.length ? (
              <ul className="space-y-3">
                {entries.data.map((e) => (
                  <li key={e.id} className="row-card flex flex-wrap items-center gap-4">
                    <Avatar name={e.profile?.full_name ?? '?'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {e.profile?.full_name}
                        {e.source === 'manual' && <Badge tone="warning">manual</Badge>}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(e.clock_in), 'EEE d MMM')} · {format(new Date(e.clock_in), 'HH:mm')} – {e.clock_out && format(new Date(e.clock_out), 'HH:mm')} · break {e.break_minutes} min
                      </p>
                      {e.note && <p className="mt-0.5 text-xs text-muted-foreground">“{e.note}”</p>}
                    </div>
                    <p className="text-lg font-semibold tabular-nums">{formatMinutes(e.net_minutes)}</p>
                    <ReviewButtons
                      subject={`${e.profile?.full_name ?? 'Entry'}, ${format(new Date(e.clock_in), 'd MMM')}`}
                      pending={reviewEntry.isPending}
                      onDecide={(approve, note) => reviewEntry.mutate({ id: e.id, approve, note })}
                    />
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="All time entries are approved" icon={<CheckCircle2 className="h-6 w-6 text-success" />} />}
          </QueryState>
        </Section>
      ) : (
        <Section title="Absence requests" icon={CalendarDays}>
          <QueryState isLoading={requests.isLoading} error={requests.error}>
            {requests.data?.length ? (
              <ul className="space-y-3">
                {requests.data.map((a) => (
                  <li key={a.id} className="row-card flex flex-wrap items-center gap-4">
                    <Avatar name={a.profile?.full_name ?? '?'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">{a.profile?.full_name} <Badge>{ABSENCE_LABEL[a.type]}</Badge></p>
                      <p className="text-sm text-muted-foreground">{format(new Date(a.start_date), 'd MMM')} – {format(new Date(a.end_date), 'd MMM yyyy')}</p>
                      {a.reason && <p className="mt-0.5 text-xs text-muted-foreground">“{a.reason}”</p>}
                    </div>
                    <p className="text-lg font-semibold">{a.days} {a.days === 1 ? 'day' : 'days'}</p>
                    <ReviewButtons
                      subject={`${a.profile?.full_name ?? 'Request'}, ${ABSENCE_LABEL[a.type]}`}
                      pending={reviewAbsence.isPending}
                      onDecide={(approve, note) => reviewAbsence.mutate({ id: a.id, approve, note })}
                    />
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No requests waiting" icon={<CheckCircle2 className="h-6 w-6 text-success" />} />}
          </QueryState>
          <p className="mt-4 text-xs text-muted-foreground">Approving leave books the days and cancels clashing shifts automatically.</p>
        </Section>
      )}
    </>
  );
}
