import { useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { useAddHoliday, useDeleteHoliday, useSaveSetting, useSettings } from '@/features/admin';
import { useHolidays } from '@/features/absences';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHero } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import type { SystemSetting } from '@/types/models';

export function SettingsPage() {
  const settings = useSettings();
  return (
    <>
      <PageHero title="System Settings" subtitle={['Company-wide configuration', 'Every change is audited']} />
      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <h2 className="mb-4 font-semibold">System</h2>
          <QueryState isLoading={settings.isLoading} error={settings.error}>
            <div className="space-y-5">
              {(settings.data ?? []).map((s) => <SettingRow key={s.key} setting={s} />)}
            </div>
          </QueryState>
        </GlassCard>
        <Holidays />
      </div>
    </>
  );
}

function SettingRow({ setting }: { setting: SystemSetting }) {
  const save = useSaveSetting();
  const numeric = typeof setting.value === 'number';
  const [value, setValue] = useState(String(setting.value ?? ''));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ key: setting.key, value: numeric ? Number(value) : value.trim() });
  };

  return (
    <form onSubmit={onSubmit} className="flex items-end gap-2">
      <Field label={setting.description ?? setting.key} className="flex-1">
        {(p) => <Input {...p} type={numeric ? 'number' : 'text'} value={value} onChange={(e) => setValue(e.target.value)} />}
      </Field>
      <Button type="submit" variant="outline" loading={save.isPending} disabled={value === String(setting.value ?? '')}>Save</Button>
    </form>
  );
}

function Holidays() {
  const holidays = useHolidays();
  const add = useAddHoliday();
  const remove = useDeleteHoliday();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate({ holiday_date: date, name: name.trim() }, { onSuccess: () => { setDate(''); setName(''); } });
  };

  return (
    <GlassCard>
      <h2 className="mb-1 font-semibold">Public holidays</h2>
      <p className="mb-4 text-sm text-muted-foreground">Not counted as absence days.</p>
      <form onSubmit={onSubmit} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field label="Date">{(p) => <Input {...p} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label="Name" className="flex-1">{(p) => <Input {...p} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Button type="submit" loading={add.isPending}><Plus /> Add</Button>
      </form>
      <QueryState isLoading={holidays.isLoading} error={holidays.error}>
        {holidays.data?.length ? (
          <ul className="divide-y divide-glass-border/20">
            {holidays.data.map((h) => (
              <li key={h.holiday_date} className="flex items-center justify-between py-2 text-sm">
                <span><span className="tabular-nums text-muted-foreground">{format(new Date(h.holiday_date), 'EEE d MMM yyyy')}</span> · {h.name}</span>
                <Button size="icon" variant="ghost" aria-label={`Remove ${h.name}`} onClick={() => remove.mutate(h.holiday_date)}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No holidays configured" />
        )}
      </QueryState>
    </GlassCard>
  );
}
