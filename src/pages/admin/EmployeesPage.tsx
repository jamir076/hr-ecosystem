import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, CalendarDays, Mail, Pencil, Search, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import {
  useDepartments, useInviteEmployee, usePeople, useSensitiveSection, useUpdateProfile, useUpdateRole, useUpdateSensitiveSection,
} from '@/features/people';
import { GlassCard } from '@/components/ui/glass-card';
import { Avatar, Badge, PageHero, Section, StatCard, StatGrid } from '@/components/ui/display';
import { useApprovedAbsences } from '@/features/absences';
import { isoDate } from '@/lib/time';
import { cn } from '@/lib/utils';
import { QueryState } from '@/components/ui/feedback';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { ROLES, ROLE_LABEL } from '@/lib/roles';
import { inviteSchema, type InviteValues } from '@/lib/validation';
import type { AppRole, ContractType, PayrollType, ProfileWithRole } from '@/types/models';

const CONTRACTS: Record<ContractType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  mini_job: 'Mini job',
  temporary: 'Temporary',
  working_student: 'Working student',
};

export function EmployeesPage() {
  const people = usePeople();
  const { data: departments = [] } = useDepartments();
  const today = isoDate(new Date());
  const absent = useApprovedAbsences(today, today).data ?? [];
  const [query, setQuery] = useState('');
  const [dept, setDept] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProfileWithRole | null>(null);
  const [payrollFor, setPayrollFor] = useState<ProfileWithRole | null>(null);

  const all = people.data ?? [];
  const active = all.filter((p) => p.is_active);
  const onLeave = new Map(absent.map((a) => [a.user_id, a.type]));
  const sick = absent.filter((a) => a.type === 'sick').length;
  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (p) =>
      (!dept || p.department_id === dept) &&
      (!q || p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || (p.job_title ?? '').toLowerCase().includes(q)),
  );

  return (
    <>
      <PageHero title="All Employees" subtitle={['System-wide Employee Management', `${all.length} Total Employees`]} />

      <StatGrid>
        <StatCard featured icon={Users} value={all.length} label="Total Employees" badge={`${all.length - active.length} inactive`} />
        <StatCard icon={UserCheck} tone="success" value={active.length} label="Active" badge={`${all.length ? Math.round((active.length / all.length) * 100) : 0}% active rate`} badgeTone="success" />
        <StatCard icon={CalendarDays} tone="warning" value={absent.length} label="On Leave Today" badge={`${absent.length - sick} Leave, ${sick} Sick`} />
        <StatCard icon={Building2} tone="accent" value={departments.length} label="Departments" badge={`${departments.filter((d) => d.is_active).length} open`} />
      </StatGrid>

      <GlassCard className="mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="h-11 pl-9" placeholder="Search employees..." aria-label="Search employees" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex flex-1 flex-wrap gap-2" role="group" aria-label="Filter by department">
          {[{ id: null, name: 'All' }, ...departments].map((d) => (
            <button
              key={d.id ?? 'all'}
              type="button"
              aria-pressed={dept === d.id}
              onClick={() => setDept(d.id)}
              className={cn(
                'rounded-xl border px-4 py-2 text-sm font-medium transition-colors',
                dept === d.id ? 'border-transparent bg-primary text-white' : 'border-white/[0.07] bg-black/40 hover:bg-black/60',
              )}
            >
              {d.name}
            </button>
          ))}
        </div>
        <InviteDialog />
      </GlassCard>

      <Section title="Employee Directory" icon={Users} actions={<Badge>{rows.length} showing</Badge>}>
        <QueryState isLoading={people.isLoading} error={people.error}>
          <ul className="space-y-3">
            {rows.map((p) => {
              const leave = onLeave.get(p.id);
              return (
                <li key={p.id} className="row-card flex flex-wrap items-center gap-4 sm:flex-nowrap">
                  <Avatar name={p.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-lg font-medium">
                      {p.full_name}
                      {!p.is_active ? <Badge tone="danger">Inactive</Badge> : leave ? <Badge>{leave === 'sick' ? 'Sick' : 'On Leave'}</Badge> : <Badge tone="primary">Active</Badge>}
                      {p.department ? <Badge tone="soft">{p.department.name}</Badge> : <Badge tone="warning">Unassigned</Badge>}
                      {p.user_roles && p.user_roles.role !== 'employee' && <Badge>{ROLE_LABEL[p.user_roles.role]}</Badge>}
                    </p>
                    <p className="text-muted-foreground">{p.job_title ?? '—'}</p>
                    <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" aria-hidden />{p.email}</span>
                      {p.hired_on && <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden />Hired: {p.hired_on}</span>}
                    </p>
                  </div>
                  {p.contract_type && <Badge className="px-3 py-1">{CONTRACTS[p.contract_type]}{p.weekly_hours ? ` · ${p.weekly_hours}h` : ''}</Badge>}
                  <div className="flex">
                    <Button size="icon" variant="ghost" aria-label={`Edit ${p.full_name}`} onClick={() => setEditing(p)}><Pencil /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Payroll data for ${p.full_name}`} onClick={() => setPayrollFor(p)}><Wallet /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length === 0 && <p className="py-8 text-center text-muted-foreground">No employees match this filter.</p>}
        </QueryState>
      </Section>

      {editing && <EditDialog person={editing} onClose={() => setEditing(null)} />}
      {payrollFor && <PayrollDialog person={payrollFor} onClose={() => setPayrollFor(null)} />}
    </>
  );
}

function InviteDialog() {
  const [open, setOpen] = useState(false);
  const { data: departments = [] } = useDepartments();
  const invite = useInviteEmployee();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', fullName: '', role: 'employee', departmentId: '', jobTitle: '' },
  });

  const onSubmit = handleSubmit((raw) => {
    const v = inviteSchema.parse(raw);
    invite.mutate(v, { onSuccess: () => { setOpen(false); reset(); } });
  });

  return (
    <>
      <Button className="h-11" onClick={() => setOpen(true)}><UserPlus /> Add Employee</Button>
      <Dialog open={open} onOpenChange={setOpen} title="Invite employee" description="They receive an e-mail link to set their own password.">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Full name" error={errors.fullName?.message}>{(p) => <Input {...p} {...register('fullName')} />}</Field>
          <Field label="E-mail" error={errors.email?.message}>{(p) => <Input {...p} type="email" {...register('email')} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role">
              {(p) => <Select {...p} {...register('role')}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}
            </Field>
            <Field label="Store">
              {(p) => (
                <Select {...p} {...register('departmentId')}>
                  <option value="">None yet</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <Field label="Job title (optional)" error={errors.jobTitle?.message}>{(p) => <Input {...p} {...register('jobTitle')} />}</Field>
          <Button type="submit" className="w-full" loading={invite.isPending}>Send invitation</Button>
        </form>
      </Dialog>
    </>
  );
}

function EditDialog({ person, onClose }: { person: ProfileWithRole; onClose: () => void }) {
  const { userId } = useCurrentUser();
  const isSelf = person.id === userId;
  const { data: departments = [] } = useDepartments();
  const updateProfile = useUpdateProfile(person.id);
  const updateRole = useUpdateRole();

  const { register, handleSubmit } = useForm({
    defaultValues: {
      role: person.user_roles?.role ?? 'employee',
      department_id: person.department_id ?? '',
      job_title: person.job_title ?? '',
      contract_type: person.contract_type ?? '',
      weekly_hours: person.weekly_hours?.toString() ?? '',
      hired_on: person.hired_on ?? '',
      contract_ends: person.contract_ends ?? '',
      is_active: person.is_active ? 'yes' : 'no',
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    await updateProfile.mutateAsync({
      department_id: v.department_id || null,
      job_title: v.job_title.trim() || null,
      contract_type: (v.contract_type || null) as ContractType | null,
      weekly_hours: v.weekly_hours === '' ? null : Number(v.weekly_hours),
      hired_on: v.hired_on || null,
      contract_ends: v.contract_ends || null,
      is_active: v.is_active === 'yes',
    });
    if (!isSelf && v.role !== person.user_roles?.role) {
      await updateRole.mutateAsync({ userId: person.id, role: v.role as AppRole });
    }
    onClose();
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={person.full_name} description={person.email} className="max-w-lg">
      <form onSubmit={(e) => void onSubmit(e).catch(() => undefined)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" hint={isSelf ? 'You cannot change your own role.' : undefined}>
          {(p) => <Select {...p} disabled={isSelf} {...register('role')}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}
        </Field>
        <Field label="Store">
          {(p) => (
            <Select {...p} {...register('department_id')}>
              <option value="">Unassigned</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Job title">{(p) => <Input {...p} maxLength={80} {...register('job_title')} />}</Field>
        <Field label="Contract">
          {(p) => (
            <Select {...p} {...register('contract_type')}>
              <option value="">—</option>
              {(Object.keys(CONTRACTS) as ContractType[]).map((c) => <option key={c} value={c}>{CONTRACTS[c]}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Hours per week">{(p) => <Input {...p} type="number" min={0} max={48} step={0.5} {...register('weekly_hours')} />}</Field>
        <Field label="Status" hint={isSelf ? 'You cannot deactivate yourself.' : undefined}>
          {(p) => (
            <Select {...p} disabled={isSelf} {...register('is_active')}>
              <option value="yes">Active</option>
              <option value="no">Deactivated (no access)</option>
            </Select>
          )}
        </Field>
        <Field label="Hired on">{(p) => <Input {...p} type="date" {...register('hired_on')} />}</Field>
        <Field label="Contract ends">{(p) => <Input {...p} type="date" {...register('contract_ends')} />}</Field>
        <div className="sm:col-span-2">
          <Button type="submit" className="w-full" loading={updateProfile.isPending || updateRole.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function PayrollDialog({ person, onClose }: { person: ProfileWithRole; onClose: () => void }) {
  const payroll = useSensitiveSection('payroll', person.id);
  const update = useUpdateSensitiveSection('payroll', person.id);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`Payroll · ${person.full_name}`} description="Visible only to the employee and admins. Changes are audited.">
      <QueryState isLoading={payroll.isLoading} error={payroll.error}>
        {payroll.data && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const text = (k: string) => String(f.get(k) ?? '').trim() || null;
              update.mutate(
                {
                  tax_id: text('tax_id'),
                  social_security_number: text('social_security_number')?.toUpperCase() ?? null,
                  tax_class: text('tax_class') ? Number(text('tax_class')) : null,
                  health_insurance: text('health_insurance'),
                  payroll_type: text('payroll_type') as PayrollType | null,
                },
                { onSuccess: onClose },
              );
            }}
          >
            <Field label="Tax ID (11 digits)">{(p) => <Input {...p} name="tax_id" inputMode="numeric" pattern="[0-9]{11}" defaultValue={payroll.data?.tax_id ?? ''} />}</Field>
            <Field label="Social security number">{(p) => <Input {...p} name="social_security_number" defaultValue={payroll.data?.social_security_number ?? ''} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tax class">
                {(p) => (
                  <Select {...p} name="tax_class" defaultValue={payroll.data?.tax_class?.toString() ?? ''}>
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5, 6].map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Payroll type">
                {(p) => (
                  <Select {...p} name="payroll_type" defaultValue={payroll.data?.payroll_type ?? ''}>
                    <option value="">—</option>
                    <option value="monthly">Monthly salary</option>
                    <option value="hourly">Hourly wage</option>
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Health insurance">{(p) => <Input {...p} name="health_insurance" defaultValue={payroll.data?.health_insurance ?? ''} />}</Field>
            <Button type="submit" className="w-full" loading={update.isPending}>Save payroll data</Button>
          </form>
        )}
      </QueryState>
    </Dialog>
  );
}
