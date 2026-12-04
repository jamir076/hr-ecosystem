import { useState } from 'react';
import { addDays, format, isSameDay, isToday, startOfDay, startOfWeek } from 'date-fns';
import { Clock, Pencil, PlayCircle, Square, Trash2 } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useClockIn, useDeleteEntry, useMyWorkLogs, useOpenSession } from '@/features/time';
import { ClockOutDialog, useElapsedSeconds } from '@/components/layout/ClockButton';
import { ManualEntryDialog } from '@/components/time/ManualEntryDialog';
import { Badge, PageHeader, Section, StatusBadge } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { formatMinutes } from '@/lib/time';
import { cn } from '@/lib/utils';

const pad = (n: number) => String(n).padStart(2, '0');
const hms = (s: number) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

export function TimePage() {
  const { userId, profile } = useCurrentUser();
  const logs = useMyWorkLogs(userId, 60);
  const session = useOpenSession(userId).data;
  const clockIn = useClockIn();
  const remove = useDeleteEntry();
  const [clockOutOpen, setClockOutOpen] = useState(false);
  const elapsed = useElapsedSeconds(session);

  const counted = (logs.data ?? []).filter((l) => l.status !== 'rejected');
  const todaySeconds = counted.filter((l) => isToday(new Date(l.clock_in))).reduce((s, l) => s + (l.net_minutes ?? 0) * 60, 0) + elapsed;
  const weekStart = startOfWeek(startOfDay(new Date()), { weekStartsOn: 1 });
  const week = Array.from({ length: 5 }, (_, i) => addDays(weekStart, i)).map((day) => ({
    day,
    minutes: counted.filter((l) => isSameDay(new Date(l.clock_in), day)).reduce((s, l) => s + (l.net_minutes ?? 0), 0)
      + (session && isToday(day) ? Math.floor(elapsed / 60) : 0),
  }));
  const weekTotal = week.reduce((s, d) => s + d.minutes, 0);
  const target = (profile.weekly_hours ?? 40) * 60;

  return (
    <>
      <PageHeader
        title="Time Tracking"
        icon={Clock}
        actions={<ManualEntryDialog userId={userId} defaultDepartmentId={profile.department_id} />}
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Section title="Current Session">
          <div className="py-4 text-center">
            <p className="text-5xl font-bold tabular-nums text-primary sm:text-6xl" aria-live="off">{hms(todaySeconds)}</p>
            <p className="mt-3 text-muted-foreground">Time worked today</p>
            <div className="mt-6 flex justify-center gap-3">
              <Button onClick={() => clockIn.mutate(undefined)} loading={clockIn.isPending} disabled={Boolean(session)} size="lg">
                <PlayCircle /> Clock In
              </Button>
              <Button variant="outline" size="lg" disabled={!session} onClick={() => setClockOutOpen(true)}>
                <Square /> Clock Out
              </Button>
            </div>
          </div>
        </Section>

        <Section title="Weekly Overview">
          <ul className="space-y-3">
            {week.map(({ day, minutes }) => (
              <li key={day.toISOString()} className="flex justify-between">
                <span className="text-muted-foreground">{format(day, 'EEEE')}</span>
                <span className={cn('tabular-nums', isToday(day) && 'font-semibold text-primary')}>
                  {minutes ? `${(minutes / 60).toFixed(1)}h` : '-'}{isToday(day) && ' (Today)'}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between border-t border-white/[0.06] pt-4 font-semibold">
            <span>Total</span>
            <span className="tabular-nums text-primary">{(weekTotal / 60).toFixed(1)}h / {target / 60}h</span>
          </div>
        </Section>
      </div>

      <Section title="Entries — last 60 days">
        <QueryState isLoading={logs.isLoading} error={logs.error}>
          {logs.data?.length ? (
            <ul className="space-y-2">
              {logs.data.map((log) => (
                <li key={log.id} className="row-card flex flex-wrap items-center gap-x-6 gap-y-2">
                  <div className="min-w-36">
                    <p className="font-medium">{format(new Date(log.clock_in), 'EEE d MMM')}</p>
                    <p className="text-sm tabular-nums text-muted-foreground">
                      {format(new Date(log.clock_in), 'HH:mm')} – {log.clock_out ? format(new Date(log.clock_out), 'HH:mm') : 'now'}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">Break {log.break_minutes} min</p>
                  <p className="font-semibold tabular-nums">{formatMinutes(log.net_minutes)}</p>
                  <div className="flex flex-1 items-center gap-2">
                    <StatusBadge status={log.status} />
                    {log.source === 'manual' && <Badge><Pencil className="mr-1 h-3 w-3" />manual</Badge>}
                    {log.status === 'rejected' && log.review_note && <span className="text-xs text-danger">{log.review_note}</span>}
                  </div>
                  {log.status !== 'approved' && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Delete entry"
                      disabled={remove.isPending}
                      onClick={() => { if (window.confirm('Delete this time entry?')) remove.mutate(log.id); }}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No time entries yet">Clock in above, or add a manual entry.</EmptyState>
          )}
        </QueryState>
        <p className="mt-4 text-xs text-muted-foreground">Approved entries are locked for payroll. Legal breaks (30 min after 6 h, 45 min after 9 h) are applied automatically.</p>
      </Section>

      {session && <ClockOutDialog open={clockOutOpen} onOpenChange={setClockOutOpen} elapsedMinutes={Math.floor(elapsed / 60)} />}
    </>
  );
}
