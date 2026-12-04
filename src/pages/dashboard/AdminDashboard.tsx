import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, formatDistanceToNow, startOfDay } from 'date-fns';
import {
  Activity, AlertCircle, Building2, CalendarClock, CheckCircle2, Clock, FileText, HelpCircle, Plus, ScrollText,
  Settings, ShieldCheck, TrendingUp, UserPlus, Users, UserX,
} from 'lucide-react';
import { usePeople, useDepartments } from '@/features/people';
import { useEntriesToReview, useLiveSessions } from '@/features/time';
import { useRequestsToReview } from '@/features/absences';
import { useAuditTrail } from '@/features/admin';
import { useCurrentUser } from '@/providers/AuthProvider';
import { PATHS } from '@/components/layout/navigation';
import { SupportDialog } from '@/components/layout/SupportDialog';
import { Badge, PageHero, Progress, Section, StatCard, StatGrid } from '@/components/ui/display';
import { Button } from '@/components/ui/button';
import { isoDate } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Empty } from './parts';

const TABLE_LABEL: Record<string, string> = {
  user_roles: 'Role', profiles: 'Employee profile', employee_personal: 'Personal data', employee_payroll: 'Payroll data',
  employee_bank: 'Bank details', absences: 'Absence', absence_balances: 'Leave balance', work_logs: 'Time entry',
  documents: 'Document', departments: 'Department', system_settings: 'Setting',
};
const ACTION_LABEL = { INSERT: 'created', UPDATE: 'updated', DELETE: 'deleted' } as const;

export function AdminDashboard() {
  const { userId } = useCurrentUser();
  const [supportOpen, setSupportOpen] = useState(false);
  const people = usePeople().data ?? [];
  const departments = useDepartments().data ?? [];
  const live = useLiveSessions().data ?? [];
  const entries = useEntriesToReview(userId).data ?? [];
  const requests = useRequestsToReview(userId).data ?? [];
  const audit = useAuditTrail(null).data ?? [];

  const active = people.filter((p) => p.is_active);
  const managers = active.filter((p) => p.user_roles?.role === 'manager');
  const openStores = departments.filter((d) => d.is_active);
  const online = active.length ? Math.round((live.length / active.length) * 100) : 0;
  const nameOf = new Map(people.map((p) => [p.id, p.full_name]));

  const in30 = isoDate(addDays(startOfDay(new Date()), 30));
  const today = isoDate(new Date());
  const expiring = active.filter((p) => p.contract_ends && p.contract_ends >= today && p.contract_ends <= in30);
  const unassigned = active.filter((p) => !p.department_id && p.user_roles?.role !== 'admin');

  // Real alerts only — every row is computed from the database.
  const alerts = [
    expiring.length > 0 && { tone: 'danger', icon: AlertCircle, title: 'Contract Expiring Soon', text: `${expiring.length} employee${expiring.length > 1 ? 's have' : ' has'} a contract ending within 30 days`, action: 'Review', to: PATHS.employees },
    entries.length > 0 && { tone: 'warning', icon: Clock, title: 'Time Entries Waiting', text: `${entries.length} entr${entries.length > 1 ? 'ies need' : 'y needs'} approval before payroll`, action: 'Check', to: PATHS.approvals },
    requests.length > 0 && { tone: 'warning', icon: CalendarClock, title: 'Absence Requests', text: `${requests.length} request${requests.length > 1 ? 's' : ''} waiting for a decision`, action: 'Check', to: PATHS.approvals },
    unassigned.length > 0 && { tone: 'neutral', icon: UserX, title: 'Unassigned Employees', text: `${unassigned.length} employee${unassigned.length > 1 ? 's have' : ' has'} no department yet`, action: 'Assign', to: PATHS.employees },
  ].filter(Boolean) as { tone: 'danger' | 'warning' | 'neutral'; icon: typeof Clock; title: string; text: string; action: string; to: string }[];

  const toneClass = {
    danger: 'border-danger/30 bg-danger/[0.07] [&_svg]:text-danger',
    warning: 'border-warning/30 bg-warning/[0.07] [&_svg]:text-warning',
    neutral: '[&_svg]:text-primary',
  };

  return (
    <>
      <PageHero title="System Administration" subtitle={['HR Ecosystem Overview', 'All Departments']} />

      <StatGrid>
        <StatCard featured icon={Users} value={active.length} label="Total Employees" badge="All Users" />
        <StatCard icon={Users} tone="accent" value={managers.length} label="Managers" badge={`${openStores.length} Departments`} />
        <StatCard icon={Building2} tone="warning" value={openStores.length} label="Departments" badge="Active" />
        <StatCard icon={Activity} tone="success" value={live.length} label="Active Today" badge={`${online}% online`} badgeTone="success" />
      </StatGrid>

      <Section title="Department Management" icon={Building2} className="mb-6" actions={<Button asChild><Link to={PATHS.stores}><Plus /> Add Store</Link></Button>}>
        {departments.length ? (
          <ul className="space-y-3">
            {departments.map((d) => (
              <li key={d.id} className="row-card">
                <p className="font-medium">{d.name} {!d.is_active && <Badge className="ml-2">Closed</Badge>}</p>
                <p className="text-sm text-muted-foreground">{d.address ?? 'No address'}</p>
              </li>
            ))}
          </ul>
        ) : <Empty>No departments yet</Empty>}
      </Section>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="System Notifications" icon={AlertCircle} actions={alerts.length > 0 && <Badge tone="danger">{alerts.length} Open</Badge>}>
          <ul className="space-y-3">
            {alerts.map((a) => (
              <li key={a.title} className={cn('row-card flex items-center gap-4', toneClass[a.tone])}>
                <a.icon className="h-5 w-5 shrink-0" aria-hidden />
                <div className="flex-1">
                  <p className="font-medium">{a.title}</p>
                  <p className="text-sm text-muted-foreground">{a.text}</p>
                </div>
                <Button asChild size="sm" variant="outline"><Link to={a.to}>{a.action}</Link></Button>
              </li>
            ))}
            <li className="row-card flex items-center gap-4">
              <ShieldCheck className="h-5 w-5 shrink-0 text-success" aria-hidden />
              <div className="flex-1">
                <p className="font-medium">Access Rules Active</p>
                <p className="text-sm text-muted-foreground">Row Level Security enforces every permission in the database</p>
              </div>
              <Badge>Enforced</Badge>
            </li>
          </ul>
        </Section>

        <Section title="Quick Actions" icon={Settings}>
          <div className="space-y-3">
            <Button asChild className="h-12 w-full justify-start"><Link to={PATHS.employees}><UserPlus /> Add New Employee</Link></Button>
            {[
              { label: 'Manage Departments', to: PATHS.stores, icon: Building2 },
              { label: 'Generate Reports', to: PATHS.reports, icon: FileText },
              { label: 'Audit Trail', to: PATHS.audit, icon: ScrollText },
              { label: 'System Settings', to: PATHS.settings, icon: Settings },
            ].map(({ label, to, icon: Icon }) => (
              <Button key={to} asChild variant="outline" className="h-12 w-full justify-start"><Link to={to}><Icon /> {label}</Link></Button>
            ))}
            <Button variant="outline" className="h-12 w-full justify-start" onClick={() => setSupportOpen(true)}><HelpCircle /> Need Support?</Button>
          </div>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Section title="Department Overview" icon={TrendingUp}>
          {openStores.length ? (
            <ul className="space-y-3">
              {openStores.map((d) => {
                const staff = active.filter((p) => p.department_id === d.id);
                const working = live.filter((s) => staff.some((p) => p.id === s.user_id)).length;
                return (
                  <li key={d.id} className="row-card">
                    <div className="flex items-center justify-between">
                      <p className="font-medium">{d.name}</p>
                      <Badge>{staff.length} people</Badge>
                    </div>
                    <div className="mb-2 mt-3 flex justify-between text-sm text-muted-foreground">
                      <span>Working now</span><span>{working}/{staff.length}</span>
                    </div>
                    <Progress value={working} max={staff.length} label={`${d.name} working now`} />
                  </li>
                );
              })}
            </ul>
          ) : <Empty>No departments yet</Empty>}
        </Section>

        <Section title="Recent System Activity" icon={Activity} actions={<Button asChild size="sm" variant="outline"><Link to={PATHS.audit}>Full audit trail</Link></Button>}>
          {audit.length ? (
            <ul className="space-y-2">
              {audit.slice(0, 6).map((e) => (
                <li key={e.id} className="row-card flex gap-3 py-3">
                  <span className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', e.action === 'DELETE' ? 'bg-danger' : e.action === 'INSERT' ? 'bg-success' : 'bg-warning')} aria-hidden />
                  <div>
                    <p className="font-medium">{TABLE_LABEL[e.table_name] ?? e.table_name} {ACTION_LABEL[e.action]}</p>
                    <p className="text-sm text-muted-foreground">
                      by {e.actor_id ? nameOf.get(e.actor_id) ?? 'a user' : 'the system'} • {formatDistanceToNow(new Date(e.created_at), { addSuffix: true })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center justify-center gap-2 py-8 text-muted-foreground"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> No activity yet</p>
          )}
        </Section>
      </div>

      <SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </>
  );
}
