import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, endOfMonth, format, formatDistanceToNow, isToday, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { Calendar, CalendarDays, Clock, FileText, History, PlayCircle, Square, TrendingUp, Upload, User } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useClockIn, useMyWorkLogs, useOpenSession } from '@/features/time';
import { useBalance } from '@/features/absences';
import { useMyShifts } from '@/features/shifts';
import { useNotifications } from '@/features/notifications';
import { useDocuments } from '@/features/documents';
import { useHoursReport } from '@/features/admin';
import { ClockOutDialog, useElapsedSeconds } from '@/components/layout/ClockButton';
import { PATHS } from '@/components/layout/navigation';
import { ManualEntryDialog } from '@/components/time/ManualEntryDialog';
import { AbsenceRequestDialog } from '@/components/absences/AbsenceRequestDialog';
import { Badge, PageHero, Progress, Section } from '@/components/ui/display';
import { Button } from '@/components/ui/button';
import { formatMinutes, isoDate } from '@/lib/time';
import { ActionCard, Empty, LiveClock, Metric } from './parts';

const CONTRACT_LABEL: Record<string, string> = {
  full_time: 'Full-time', part_time: 'Part-time', mini_job: 'Mini job', temporary: 'Temporary', working_student: 'Working student',
};

const hours = (minutes: number) => `${(minutes / 60).toFixed(1)}h`;

export function EmployeeDashboard() {
  const { userId, profile } = useCurrentUser();
  const firstName = profile.preferred_name ?? profile.full_name.split(' ')[0];

  const session = useOpenSession(userId).data;
  const clockIn = useClockIn();
  const elapsedMin = Math.floor(useElapsedSeconds(session) / 60);
  const [clockOutOpen, setClockOutOpen] = useState(false);

  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const logs = useMyWorkLogs(userId, 31).data ?? [];
  const balance = useBalance(userId, today.getFullYear()).data;
  const shifts = useMyShifts(userId, today.toISOString(), addDays(today, 14).toISOString()).data ?? [];
  const notifications = useNotifications(userId).data ?? [];
  const documents = useDocuments(userId).data ?? [];
  const month = useHoursReport(isoDate(startOfMonth(today)), isoDate(endOfMonth(today))).data?.[0];

  const counted = logs.filter((l) => l.status !== 'rejected');
  const todayMin = counted.filter((l) => isToday(new Date(l.clock_in))).reduce((s, l) => s + (l.net_minutes ?? 0), 0) + (session ? elapsedMin : 0);
  const weekMin = counted.filter((l) => new Date(l.clock_in) >= weekStart).reduce((s, l) => s + (l.net_minutes ?? 0), 0) + (session ? elapsedMin : 0);
  const targetMin = (profile.weekly_hours ?? 40) * 60;
  const daysWorked = new Set(counted.filter((l) => new Date(l.clock_in) >= startOfMonth(today)).map((l) => isoDate(new Date(l.clock_in)))).size;
  const vacationLeft = balance ? balance.vacation_days_total - balance.vacation_days_used : null;
  const next = shifts[0];
  const nextThreeDays = shifts.filter((s) => new Date(s.starts_at) < addDays(today, 3));

  return (
    <>
      <PageHero title={`Welcome back, ${firstName}!`} />
      <p className="-mt-6 mb-8 text-center text-muted-foreground"><LiveClock /></p>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ActionCard icon={Clock} featured title="Time Tracking" subtitle={session ? `Running · ${formatMinutes(elapsedMin)}` : 'Ready to clock in'}>
          {session ? (
            <Button variant="outline" className="w-full" onClick={() => setClockOutOpen(true)}><Square /> Clock Out</Button>
          ) : (
            <Button className="w-full" loading={clockIn.isPending} onClick={() => clockIn.mutate(undefined)}><PlayCircle /> Clock In</Button>
          )}
        </ActionCard>
        <ActionCard icon={User} tone="accent" title={profile.full_name} subtitle={profile.department?.name ?? 'Not assigned'}>
          <Badge className="w-full justify-center py-1">{profile.contract_type ? CONTRACT_LABEL[profile.contract_type] : 'Contract pending'}</Badge>
        </ActionCard>
        <ActionCard icon={Calendar} tone="warning" title="Next Shift" subtitle={next ? `${format(new Date(next.starts_at), 'EEE d MMM')} · ${format(new Date(next.starts_at), 'HH:mm')}–${format(new Date(next.ends_at), 'HH:mm')}` : 'Nothing planned'}>
          <Button asChild variant="outline" className="w-full"><Link to={PATHS.roster}>View Roster Plan</Link></Button>
        </ActionCard>
        <ActionCard icon={CalendarDays} tone="success" title="Request Off" subtitle={`${vacationLeft ?? '—'} days available`}>
          <AbsenceRequestDialog userId={userId} vacationLeft={vacationLeft} label="Request Time Off" buttonVariant="outline" buttonClassName="w-full" />
        </ActionCard>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 text-xl font-semibold">Manual Time Entry</h2>
          <ManualEntryDialog userId={userId} defaultDepartmentId={profile.department_id} buttonClassName="h-12 w-full" />
        </div>
        <div>
          <h2 className="mb-3 text-xl font-semibold">Upcoming Shifts</h2>
          <Section title="Next 3 Days" icon={Calendar} className="p-5 sm:p-6">
            {nextThreeDays.length ? (
              <ul className="space-y-2">
                {nextThreeDays.map((s) => (
                  <li key={s.id} className="row-card flex items-center justify-between py-3">
                    <span className="font-medium">{format(new Date(s.starts_at), 'EEEE d MMM')}</span>
                    <span className="tabular-nums text-primary">{format(new Date(s.starts_at), 'HH:mm')} – {format(new Date(s.ends_at), 'HH:mm')}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No upcoming shifts</Empty>}
          </Section>
        </div>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Work Hours Overview" icon={TrendingUp} actions={<Badge>This Week</Badge>}>
          <div className="grid grid-cols-3 gap-3">
            <Metric value={hours(todayMin)} label="Today" />
            <Metric value={hours(weekMin)} label="This Week" tone="primary" />
            <Metric value={`${targetMin / 60}h`} label="Target" tone="accent" />
          </div>
          <div className="mt-5 flex justify-between text-sm text-muted-foreground">
            <span>Weekly Progress</span>
            <span className="text-foreground">{(weekMin / 60).toFixed(1)}/{targetMin / 60} hours</span>
          </div>
          <div className="mt-2"><Progress value={weekMin} max={targetMin} label="Weekly progress" /></div>
        </Section>
        <Section title="Recent Activity" icon={History}>
          {notifications.length ? (
            <ul className="space-y-3">
              {notifications.slice(0, 4).map((n) => (
                <li key={n.id} className="flex gap-3">
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-muted-foreground' : 'bg-primary'}`} aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty>No recent activity</Empty>}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Section title="Documents" icon={FileText}>
          {documents.length ? (
            <ul className="mb-4 space-y-2">
              {documents.slice(0, 3).map((d) => (
                <li key={d.id} className="row-card flex items-center gap-3 py-3 text-sm">
                  <FileText className="h-4 w-4 text-primary" aria-hidden />
                  <span className="truncate">{d.name}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No documents</Empty>}
          <Button asChild variant="outline" className="w-full"><Link to={PATHS.documents}><Upload /> Upload Document</Link></Button>
        </Section>
        <Section title="Quick Stats">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric value={daysWorked} label="Days Worked" tone="success" />
            <Metric value={month ? `${(month.overtime_minutes / 60).toFixed(1)}h` : '—'} label="Overtime" tone={month && month.overtime_minutes < 0 ? 'warning' : 'success'} />
            <Metric value={counted.filter((l) => l.status === 'submitted').length} label="Awaiting Approval" tone="primary" />
            <Metric value={vacationLeft ?? '—'} label="Vacation Days" tone="accent" />
          </div>
        </Section>
      </div>

      {session && <ClockOutDialog open={clockOutOpen} onOpenChange={setClockOutOpen} elapsedMinutes={elapsedMin} />}
    </>
  );
}
