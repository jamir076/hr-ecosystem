import { Link } from 'react-router-dom';
import { addDays, endOfMonth, format, isSameDay, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { AlertTriangle, Calendar, CheckCircle2, Clock, Download, Eye, Plus, TrendingUp, Users } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { usePeople } from '@/features/people';
import { useEntriesToReview, useLiveSessions, useWorkLogsInRange } from '@/features/time';
import { ABSENCE_LABEL, useApprovedAbsences, useRequestsToReview } from '@/features/absences';
import { useShiftsInRange } from '@/features/shifts';
import { useHoursReport } from '@/features/admin';
import { PATHS } from '@/components/layout/navigation';
import { Avatar, Badge, PageHero, Progress, Section, StatCard, StatGrid, StatusBadge } from '@/components/ui/display';
import { Button } from '@/components/ui/button';
import { formatMinutes, isoDate } from '@/lib/time';
import { Empty, Metric } from './parts';

export function ManagerDashboard() {
  const { userId, profile } = useCurrentUser();
  const store = profile.department_id;
  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });

  const people = (usePeople(store).data ?? []).filter((p) => p.is_active);
  const live = useLiveSessions().data ?? [];
  const entries = useEntriesToReview(userId).data ?? [];
  const requests = useRequestsToReview(userId).data ?? [];
  const weekLogs = useWorkLogsInRange(weekStart.toISOString(), addDays(weekStart, 7).toISOString()).data ?? [];
  const shifts = useShiftsInRange(today.toISOString(), addDays(today, 4).toISOString(), store).data ?? [];
  const leave = useApprovedAbsences(isoDate(today), isoDate(addDays(today, 3))).data ?? [];
  const month = useHoursReport(isoDate(startOfMonth(today)), isoDate(endOfMonth(today))).data ?? [];

  const weekMin = weekLogs.filter((l) => l.status !== 'rejected').reduce((s, l) => s + (l.net_minutes ?? 0), 0);
  const plannedWeekMin = people.reduce((s, p) => s + (p.weekly_hours ?? 0) * 60, 0);
  const monthApproved = month.reduce((s, r) => s + r.approved_minutes, 0);
  const monthContracted = month.reduce((s, r) => s + r.contracted_minutes, 0);
  const monthOvertime = month.reduce((s, r) => s + r.overtime_minutes, 0);
  const monthAbsence = month.reduce((s, r) => s + r.absence_days, 0);
  const pending = entries.length + requests.length;

  return (
    <>
      <PageHero title="Manager Dashboard" subtitle={[profile.department?.name ?? 'No store assigned', 'Team & Rosters']} />

      <StatGrid>
        <StatCard featured icon={Users} value={people.length} label="Team Members" badge={`${live.length} Working Now`} />
        <StatCard icon={Clock} tone="success" value={`${(weekMin / 60).toFixed(1)}h`} label="Hours This Week" badge={`${plannedWeekMin / 60}h planned`} />
        <StatCard icon={TrendingUp} tone="warning" value={formatMinutes(monthOvertime)} label="Overtime This Month" badge="Approved hours" />
        <StatCard icon={AlertTriangle} tone="accent" value={pending} label="Pending Approvals">
          <Button asChild size="sm" variant="outline"><Link to={PATHS.approvals}>Review</Link></Button>
        </StatCard>
      </StatGrid>

      <Section
        title="Roster Creation"
        icon={Calendar}
        className="mb-6"
        actions={<Button asChild><Link to={PATHS.planner}><Plus /> Create Roster</Link></Button>}
      >
        {shifts.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {shifts.slice(0, 3).map((s) => (
              <div key={s.id} className="row-card">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold"><Users className="h-4 w-4 text-primary" aria-hidden />{s.profile?.full_name}</p>
                  <StatusBadge status={s.status} />
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{profile.department?.name}</p>
                <p className="mt-1">{format(new Date(s.starts_at), 'EEE d MMM')}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-primary">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {format(new Date(s.starts_at), 'HH:mm')} – {format(new Date(s.ends_at), 'HH:mm')}
                </p>
                <Button asChild variant="outline" className="mt-4 w-full"><Link to={PATHS.planner}>Edit Roster</Link></Button>
              </div>
            ))}
          </div>
        ) : <Empty>No shifts in the next days. Plan the week with “Create Roster”.</Empty>}
      </Section>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Employees Currently Working" icon={Users} actions={<Badge>{live.length} Active</Badge>}>
          {live.length ? (
            <ul className="mb-4 space-y-2">
              {live.map((s) => (
                <li key={s.id} className="row-card flex items-center gap-3 py-3">
                  <Avatar name={s.profile?.full_name ?? '?'} size="sm" />
                  <span className="flex-1 font-medium">{s.profile?.full_name}</span>
                  <span className="text-sm text-muted-foreground">since {format(new Date(s.clock_in), 'HH:mm')}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>Nobody is clocked in right now</Empty>}
          <Button asChild variant="outline" className="w-full"><Link to={PATHS.team}><Eye /> View All Team Members</Link></Button>
        </Section>

        <Section title="Upcoming Schedule" icon={Calendar}>
          <ul className="space-y-3">
            {[1, 2, 3].map((offset) => {
              const day = addDays(today, offset);
              const scheduled = new Set(shifts.filter((s) => isSameDay(new Date(s.starts_at), day)).map((s) => s.user_id)).size;
              const away = leave.filter((a) => a.start_date <= isoDate(day) && a.end_date >= isoDate(day) && people.some((p) => p.id === a.user_id)).length;
              const thin = scheduled === 0 && day.getDay() !== 0;
              return (
                <li key={offset} className={`row-card ${thin ? 'border-warning/30 bg-warning/5' : ''}`}>
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{offset === 1 ? 'Tomorrow' : format(day, 'EEEE')}</p>
                    {thin ? <Badge tone="danger">Not planned</Badge> : <Badge>{scheduled} Scheduled</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{away ? `${away} on approved leave` : 'No leave'}</p>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Section title="Department Performance" icon={TrendingUp}>
          <div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">Approved vs contracted (month)</span><span>{Math.round(monthApproved / 60)}/{Math.round(monthContracted / 60)}h</span></div>
          <Progress value={monthApproved} max={monthContracted} label="Approved hours this month" />
          <div className="my-5 grid grid-cols-2 gap-3">
            <Metric value={formatMinutes(monthOvertime)} label="Overtime" tone={monthOvertime < 0 ? 'warning' : 'success'} />
            <Metric value={monthAbsence} label="Absence Days" tone="warning" />
          </div>
          <Button asChild className="w-full"><Link to={PATHS.reports}><Download /> Export Monthly Report</Link></Button>
        </Section>

        <Section title="Pending Actions" icon={AlertTriangle}>
          {pending ? (
            <ul className="space-y-2">
              {requests.slice(0, 3).map((a) => (
                <li key={a.id} className="row-card flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{a.profile?.full_name} · {ABSENCE_LABEL[a.type]}</p>
                    <p className="text-sm text-muted-foreground">{format(new Date(a.start_date), 'd MMM')} – {format(new Date(a.end_date), 'd MMM')} · {a.days} days</p>
                  </div>
                  <Button asChild size="sm" variant="outline"><Link to={PATHS.approvals}>Review</Link></Button>
                </li>
              ))}
              {entries.slice(0, 3).map((e) => (
                <li key={e.id} className="row-card flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{e.profile?.full_name} · Time entry</p>
                    <p className="text-sm text-muted-foreground">{format(new Date(e.clock_in), 'EEE d MMM')} · {formatMinutes(e.net_minutes)}</p>
                  </div>
                  <Button asChild size="sm" variant="outline"><Link to={PATHS.approvals}>Review</Link></Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> No pending actions</p>
          )}
        </Section>
      </div>
    </>
  );
}
