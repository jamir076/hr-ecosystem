import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';
import { Calendar, CheckCircle2, Clock, Plus, UserX, Users } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useShiftsInRange } from '@/features/shifts';
import { useLiveSessions } from '@/features/time';
import { useApprovedAbsences } from '@/features/absences';
import { PATHS } from '@/components/layout/navigation';
import { Badge, PageHero, Section, StatCard, StatGrid, Tabs, type PillTone } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { isoDate } from '@/lib/time';
import { cn } from '@/lib/utils';

type Attendance = 'present' | 'late' | 'upcoming' | 'missed' | 'done';

const ATTENDANCE: Record<Attendance, { tone: PillTone; label: string; icon: string }> = {
  present: { tone: 'primary', label: 'present', icon: 'text-success' },
  late: { tone: 'warning', label: 'late', icon: 'text-warning' },
  upcoming: { tone: 'neutral', label: 'upcoming', icon: 'text-muted-foreground' },
  missed: { tone: 'danger', label: 'not clocked in', icon: 'text-danger' },
  done: { tone: 'neutral', label: 'finished', icon: 'text-muted-foreground' },
};

/** Today's plan vs reality: published shifts compared with live clock-ins. */
export function SchedulePage() {
  const { role, profile } = useCurrentUser();
  const [tab, setTab] = useState<'today' | 'week'>('today');
  const store = role === 'manager' ? profile.department_id : null;
  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });

  const shifts = useShiftsInRange(weekStart.toISOString(), addDays(weekStart, 7).toISOString(), store);
  const live = useLiveSessions().data ?? [];
  const absent = useApprovedAbsences(isoDate(today), isoDate(today)).data ?? [];

  const now = Date.now();
  const all = (shifts.data ?? []).filter((s) => s.status === 'published');
  const todays = all.filter((s) => isSameDay(new Date(s.starts_at), today));
  const status = (s: (typeof todays)[number]): Attendance => {
    const session = live.find((l) => l.user_id === s.user_id);
    const start = new Date(s.starts_at).getTime();
    if (session) return new Date(session.clock_in).getTime() > start + 5 * 60_000 ? 'late' : 'present';
    if (new Date(s.ends_at).getTime() < now) return 'done';
    return start + 5 * 60_000 < now ? 'missed' : 'upcoming';
  };
  const statuses = todays.map(status);
  const present = statuses.filter((s) => s === 'present' || s === 'late').length;

  return (
    <>
      <PageHero title="Team Schedule" subtitle={[store ? profile.department?.name : 'All Departments', 'Shift Planning & Attendance']} />

      <StatGrid>
        <StatCard featured icon={Users} value={todays.length} label="Scheduled Today" badge={`${all.length} this week`} />
        <StatCard icon={CheckCircle2} tone="success" value={present} label="Present" badge={todays.length ? `${Math.round((present / todays.length) * 100)}% attendance` : 'No shifts'} badgeTone="success" />
        <StatCard icon={Clock} tone="warning" value={statuses.filter((s) => s === 'late').length} label="Late Arrivals" badge="> 5 min after start" />
        <StatCard icon={UserX} tone="danger" value={absent.length} label="On Leave Today" badge="Approved" badgeTone={absent.length ? 'danger' : 'neutral'} />
      </StatGrid>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'This Week' }]} />

      <Section
        title={tab === 'today' ? "Today's Schedule" : 'This Week'}
        icon={Calendar}
        actions={<Button asChild><Link to={PATHS.planner}><Plus /> Add Shift</Link></Button>}
      >
        <QueryState isLoading={shifts.isLoading} error={shifts.error}>
          {tab === 'today' ? (
            todays.length ? (
              <ul className="space-y-3">
                {todays.map((s, i) => {
                  const a = ATTENDANCE[statuses[i]!];
                  return (
                    <li key={s.id} className="row-card flex items-center gap-4">
                      <CheckCircle2 className={cn('h-6 w-6 shrink-0', a.icon)} aria-hidden />
                      <div className="flex-1">
                        <p className="text-lg font-medium">{s.profile?.full_name}</p>
                        <p className="text-muted-foreground">{s.profile?.job_title ?? '—'}</p>
                      </div>
                      <div className="text-right">
                        <p className="tabular-nums">{format(new Date(s.starts_at), 'H:mm')} - {format(new Date(s.ends_at), 'H:mm')}</p>
                        <Badge tone={a.tone} className="mt-1">{a.label}</Badge>
                      </div>
                      <Button asChild variant="ghost" size="sm"><Link to={PATHS.planner}>Edit</Link></Button>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState title="No published shifts today" />
          ) : (
            <ul className="space-y-3">
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((day) => {
                const list = all.filter((s) => isSameDay(new Date(s.starts_at), day));
                return (
                  <li key={day.toISOString()} className="row-card">
                    <div className="flex items-center justify-between">
                      <p className={cn('font-medium', isSameDay(day, today) && 'text-primary')}>{format(day, 'EEEE d MMM')}</p>
                      <Badge>{list.length} Scheduled</Badge>
                    </div>
                    {list.length > 0 && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {list.map((s) => `${s.profile?.full_name?.split(' ')[0]} ${format(new Date(s.starts_at), 'H:mm')}–${format(new Date(s.ends_at), 'H:mm')}`).join(' · ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </QueryState>
      </Section>
    </>
  );
}
