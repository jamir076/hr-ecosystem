import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Lock } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useSensitiveSection, useUpdateProfile, useUpdateSensitiveSection } from '@/features/people';
import { PATHS, PROFILE_SECTIONS, type ProfileSection } from '@/components/layout/navigation';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHeader } from '@/components/ui/display';
import { useId } from 'react';
import { QueryState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { ROLE_LABEL } from '@/lib/roles';
import { maskIban } from '@/lib/utils';
import { bankSchema, emergencySchema, personalSchema } from '@/lib/validation';

const isSection = (value: string | undefined): value is ProfileSection =>
  PROFILE_SECTIONS.some((s) => s.id === value);

export function ProfilePage() {
  const { section } = useParams();
  if (!isSection(section)) return <Navigate to={`${PATHS.profile}/public`} replace />;

  const meta = PROFILE_SECTIONS.find((s) => s.id === section)!;
  return (
    <>
      <PageHeader title={meta.label} icon={meta.icon} />
      <div>
        {section === 'public' && <PublicProfile />}
        {section === 'personal' && <PersonalForm />}
        {section === 'emergency' && <EmergencyForm />}
        {section === 'payroll' && <PayrollView />}
        {section === 'bank' && <BankForm />}
      </div>
    </>
  );
}

function Privacy({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-5 flex items-start gap-2 rounded-xl bg-glass-secondary/60 p-3 text-xs text-muted-foreground">
      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

/** Read-only field styled like an input: managed by HR, shown but not editable. */
function Readonly({ label, value }: { label: string; value: React.ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <dt id={id} className="text-sm font-medium text-foreground/90">{label}</dt>
      <dd aria-labelledby={id} className="flex h-11 items-center rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 text-sm text-foreground/80">
        {value ?? '—'}
      </dd>
    </div>
  );
}

function PublicProfile() {
  const { userId, role, profile } = useCurrentUser();
  const update = useUpdateProfile(userId);
  const { register, handleSubmit } = useForm({ defaultValues: { preferred_name: profile.preferred_name ?? '' } });

  return (
    <GlassCard className="p-5 sm:p-7">
      <Privacy>Visible to your store manager and HR admins.</Privacy>
      <form onSubmit={handleSubmit((v) => update.mutate({ preferred_name: v.preferred_name.trim() || null }))}>
        <dl className="grid gap-5 sm:grid-cols-2">
          <Field label="Preferred Name">
            {(p) => <Input {...p} className="h-11" maxLength={60} placeholder={profile.full_name} {...register('preferred_name')} />}
          </Field>
          <Readonly label="Full Name" value={profile.full_name} />
          <Readonly label="Email" value={profile.email} />
          <Readonly label="Location" value={profile.department?.name ?? 'Not assigned'} />
          <Readonly label="Job Title" value={profile.job_title} />
          <Readonly label="Role" value={ROLE_LABEL[role]} />
        </dl>
        <Button type="submit" className="mt-6" loading={update.isPending}>Save Changes</Button>
      </form>
      <p className="mt-4 text-xs text-muted-foreground">Location, job title and role are managed by HR.</p>
    </GlassCard>
  );
}

/** Shared editor for the self-editable sensitive sections. */
function SectionForm<S extends z.ZodTypeAny>({
  section, schema, fields, note,
}: {
  section: 'personal' | 'bank';
  schema: S;
  fields: { name: string; label: string; type?: string; autoComplete?: string }[];
  note: string;
}) {
  const { userId } = useCurrentUser();
  const data = useSensitiveSection(section, userId);
  const update = useUpdateSensitiveSection(section, userId);
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Record<string, string>>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (data.data) {
      const row = data.data as unknown as Record<string, unknown>;
      reset(Object.fromEntries(fields.map((f) => [f.name, (row[f.name] as string | null) ?? ''])));
    }
  }, [data.data, fields, reset]);

  return (
    <GlassCard className="p-5 sm:p-7">
      <Privacy>{note}</Privacy>
      <QueryState isLoading={data.isLoading} error={data.error}>
        <form onSubmit={handleSubmit((values) => update.mutate(values as never))} className="grid gap-5 sm:grid-cols-2" noValidate>
          {fields.map((f) => (
            <Field key={f.name} label={f.label} error={errors[f.name]?.message as string | undefined}>
              {(p) => <Input {...p} className="h-11" type={f.type ?? 'text'} autoComplete={f.autoComplete ?? 'off'} {...register(f.name)} />}
            </Field>
          ))}
          <div className="sm:col-span-2">
            <Button type="submit" loading={update.isPending}>Save Changes</Button>
          </div>
        </form>
      </QueryState>
    </GlassCard>
  );
}

const PERSONAL_FIELDS = [
  { name: 'date_of_birth', label: 'Date of Birth', type: 'date', autoComplete: 'bday' },
  { name: 'gender', label: 'Gender' },
  { name: 'nationality', label: 'Nationality' },
  { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel' },
  { name: 'street', label: 'Street Address', autoComplete: 'street-address' },
  { name: 'postal_code', label: 'Postal Code', autoComplete: 'postal-code' },
  { name: 'city', label: 'City', autoComplete: 'address-level2' },
  { name: 'country', label: 'Country', autoComplete: 'country-name' },
];

const EMERGENCY_FIELDS = [
  { name: 'emergency_contact_name', label: 'Full Name' },
  { name: 'emergency_contact_relation', label: 'Relationship' },
  { name: 'emergency_contact_phone', label: 'Mobile Number (24/7)', type: 'tel' },
];

const BANK_FIELDS = [
  { name: 'iban', label: 'IBAN' },
  { name: 'bic', label: 'BIC' },
  { name: 'account_holder', label: 'Account Holder Name' },
];

const CONTRACT: Record<string, string> = {
  full_time: 'Full-time', part_time: 'Part-time', mini_job: 'Mini job', temporary: 'Temporary', working_student: 'Working student',
};

function PersonalForm() {
  const { profile } = useCurrentUser();
  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString('de-DE') : null);
  return (
    <div className="space-y-6">
      <GlassCard className="p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-semibold">Employment</h2>
        <dl className="grid gap-5 sm:grid-cols-2">
          <Readonly label="Employment Type" value={profile.contract_type ? CONTRACT[profile.contract_type] : null} />
          <Readonly label="Weekly Working Hours" value={profile.weekly_hours} />
          <Readonly label="Hiring Date" value={date(profile.hired_on)} />
          <Readonly label="Contract End Date" value={date(profile.contract_ends) ?? 'Permanent'} />
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">Contract details are maintained by HR.</p>
      </GlassCard>
      <SectionForm section="personal" schema={personalSchema} fields={PERSONAL_FIELDS} note="Only you and HR admins can see this. Your manager cannot." />
    </div>
  );
}

function EmergencyForm() {
  return <SectionForm section="personal" schema={emergencySchema} fields={EMERGENCY_FIELDS} note="Only you and HR admins can see this. Used only in an emergency." />;
}

function BankForm() {
  const { userId } = useCurrentUser();
  const data = useSensitiveSection('bank', userId);
  return (
    <>
      {data.data?.iban && (
        <p className="mb-4 text-sm text-muted-foreground">Current account: <span className="font-mono text-foreground">{maskIban(data.data.iban)}</span></p>
      )}
      <SectionForm section="bank" schema={bankSchema} fields={BANK_FIELDS} note="Only you and HR admins can see this. Changes are logged (without the number itself)." />
    </>
  );
}

function PayrollView() {
  const { userId } = useCurrentUser();
  const data = useSensitiveSection('payroll', userId);
  const p = data.data;
  return (
    <GlassCard className="p-5 sm:p-7">
      <Privacy>Maintained by HR. Only you and HR admins can see it. Contact HR if something is wrong.</Privacy>
      <QueryState isLoading={data.isLoading} error={data.error}>
        <dl className="grid gap-5 sm:grid-cols-2">
          <Readonly label="Tax ID Number" value={p?.tax_id} />
          <Readonly label="Social Security Number" value={p?.social_security_number} />
          <Readonly label="Income Tax Class" value={p?.tax_class ? `Class ${p.tax_class}` : null} />
          <Readonly label="Health Insurance Provider" value={p?.health_insurance} />
          <Readonly label="Payroll Type" value={p?.payroll_type === 'monthly' ? 'Monthly' : p?.payroll_type === 'hourly' ? 'Hourly' : null} />
        </dl>
      </QueryState>
    </GlassCard>
  );
}
