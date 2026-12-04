import { addDays, isToday, startOfDay, startOfWeek } from 'date-fns';
import { Calendar, Clock, Mail, MapPin, UserCheck, Users, UserX } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useLiveSessions, useWorkLogsInRange } from '@/features/time';
import { useApprovedAbsences } from '@/features/absences';
import { usePeople } from '@/features/people';
import { Avatar, Badge, PageHero, Progress, Section, StatCard, StatGrid } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { ROLE_LABEL } from '@/lib/roles';
import { isoDate } from '@/lib/time';

export function TeamPage() {
  const { role, profile } = useCurrentUser();
  // Managers see their store; admins see everyone. RLS enforces the same split.
  const people = usePeople(role === 'manager' ? profile.department_id : null);
  const live = useLiveSessions().data ?? [];
  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const logs = useWorkLogsInRange(weekStart.toISOString(), addDays(weekStart, 7).toISOString()).data ?? [];
  const absent = useApprovedAbsences(isoDate(today), isoDate(today)).data ?? [];

  const active = (people.data ?? []).filter((p) => p.is_active);
  const working = new Set(live.map((s) => s.user_id));
  const awayToday = absent.filter((a) => active.some((p) => p.id === a.user_id));
  const sick = awayToday.filter((a) => a.type === 'sick').length;
  const counted = logs.filter((l) => l.status !== 'rejected');
  const minutesFor = (id: string, onlyToday = false) =>
    counted.filter((l) => l.user_id === id && (!onlyToday || isToday(new Date(l.clock_in)))).reduce((s, l) => s + (l.net_minutes ?? 0), 0);
  const teamWeek = counted.reduce((s, l) => s + (l.net_minutes ?? 0), 0);

  return (
    <>
      <PageHero
        title="Team Overview"
        subtitle={[role === 'manager' ? profile.department?.name ?? 'No store' : 'All Departments', `${active.length} Team Members`]}
      />

      <StatGrid>
        <StatCard featured icon={UserCheck} value={working.size} label="Currently Working" badge="Live" />
        <StatCard icon={Users} tone="warning" value={active.length} label="Team Members" badge={`${active.filter((p) => p.user_roles?.role === 'manager').length} managers`} />
        <StatCard icon={Clock} tone="success" value={`${(teamWeek / 60).toFixed(1)}h`} label="Team Hours This Week" badge="Incl. pending" badgeTone="success" />
        <StatCard icon={UserX} tone="danger" value={awayToday.length} label="Absent Today" badge={`${sick} Sick, ${awayToday.length - sick} Leave`} badgeTone={awayToday.length ? 'danger' : 'neutral'} />
      </StatGrid>

      <Section title="Team Members" icon={Users}>
        <QueryState isLoading={people.isLoading} error={people.error}>
          {active.length ? (
            <ul className="space-y-3">
              {active.map((p) => {
                const onLeave = awayToday.some((a) => a.user_id === p.id);
                const week = minutesFor(p.id);
                const target = (p.weekly_hours ?? 0) * 60;
                return (
                  <li key={p.id} className="row-card flex flex-wrap items-center gap-4 sm:flex-nowrap">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-lg font-medium">
                        {p.full_name}
                        {working.has(p.id) ? <Badge tone="primary">Working</Badge> : onLeave ? <Badge tone="danger">Absent</Badge> : <Badge>Off</Badge>}
                        {p.user_roles?.role !== 'employee' && p.user_roles && <Badge tone="soft">{ROLE_LABEL[p.user_roles.role]}</Badge>}
                      </p>
                      <p className="text-muted-foreground">{p.job_title ?? '—'}</p>
                      <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" aria-hidden />{p.email}</span>
                        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden />{p.department?.name ?? 'No store'}</span>
                      </p>
                    </div>
                    <div className="w-full sm:w-48">
                      <div className="flex justify-around text-center">
                        <div><p className="font-semibold">{(minutesFor(p.id, true) / 60).toFixed(1)}h</p><p className="text-xs text-muted-foreground">Today</p></div>
                        <div><p className="font-semibold">{(week / 60).toFixed(1)}h</p><p className="text-xs text-muted-foreground">This Week</p></div>
                      </div>
                      <div className="mb-1 mt-2 flex justify-between text-xs text-muted-foreground">
                        <span>Progress</span><span>{target ? Math.round((week / target) * 100) : 0}%</span>
                      </div>
                      <Progress value={week} max={target} label={`${p.full_name} weekly progress`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No team members yet" icon={<Calendar className="h-6 w-6" />} />}
        </QueryState>
      </Section>
    </>
  );
}
