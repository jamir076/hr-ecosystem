import { useState } from 'react';
import type { ButtonProps } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Clock, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { useCreateManualEntry } from '@/features/time';
import { useDepartments } from '@/features/people';
import { manualEntrySchema, type ManualEntryValues } from '@/lib/validation';
import { formatMinutes, isoDate, previewEntry, toRange } from '@/lib/time';

/**
 * v1 issues fixed here: stores were a hard-coded list saved into the note
 * field, `total_hours` was never sent (so every insert failed), and nothing
 * was validated. Now stores come from the database, hours are computed by
 * the database, and the form previews the result before submitting.
 */
export function ManualEntryDialog({ userId, defaultDepartmentId, buttonVariant = 'outline', buttonClassName }: {
  userId: string;
  defaultDepartmentId: string | null;
  buttonVariant?: ButtonProps['variant'];
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const { data: departments = [] } = useDepartments();
  const create = useCreateManualEntry();

  const form = useForm<ManualEntryValues>({
    resolver: zodResolver(manualEntrySchema),
    defaultValues: { date: isoDate(new Date()), start: '09:00', end: '17:00', breakMinutes: 30, departmentId: defaultDepartmentId ?? '', note: '' },
  });
  const { register, handleSubmit, watch, reset, formState: { errors } } = form;

  const [date, start, end, breakInput] = watch(['date', 'start', 'end', 'breakMinutes']);
  const preview = date && start && end && start !== end
    ? previewEntry(toRange(date, start, end).start, toRange(date, start, end).end, Number(breakInput) || 0)
    : null;

  const onSubmit = handleSubmit((raw) => {
    const values = manualEntrySchema.parse(raw);
    const range = toRange(values.date, values.start, values.end);
    create.mutate(
      {
        userId,
        departmentId: values.departmentId,
        clockIn: range.start.toISOString(),
        clockOut: range.end.toISOString(),
        breakMinutes: values.breakMinutes,
        note: values.note,
      },
      { onSuccess: () => { setOpen(false); reset(); } },
    );
  });

  return (
    <>
      <Button variant={buttonVariant} className={buttonClassName} onClick={() => setOpen(true)}>
        <Plus /> Manual Time Entry
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Manual time entry" description="For hours you could not clock live. Your manager approves it." icon={<Clock className="h-5 w-5 text-primary" />}>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Date" error={errors.date?.message}>
            {(p) => <Input {...p} type="date" max={isoDate(new Date())} {...register('date')} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" error={errors.start?.message}>
              {(p) => <Input {...p} type="time" {...register('start')} />}
            </Field>
            <Field label="End" error={errors.end?.message} hint={end && start && end < start ? 'Ends the next day' : undefined}>
              {(p) => <Input {...p} type="time" {...register('end')} />}
            </Field>
          </div>
          <Field label="Break (minutes)" error={errors.breakMinutes?.message}>
            {(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={600} {...register('breakMinutes')} />}
          </Field>
          <Field label="Store" error={errors.departmentId?.message}>
            {(p) => (
              <Select {...p} {...register('departmentId')}>
                <option value="">Select a store</option>
                {departments.filter((d) => d.is_active).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Note (optional)" error={errors.note?.message}>
            {(p) => <Textarea {...p} rows={2} maxLength={500} {...register('note')} />}
          </Field>

          {preview && (
            <div className="rounded-xl bg-primary/10 p-3 text-sm" aria-live="polite">
              <span className="font-medium">{formatMinutes(preview.net)}</span> net working time
              {preview.breakRaised && (
                <span className="block text-xs text-muted-foreground">
                  Includes the legal minimum break of {preview.breakMinutes} min.
                </span>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button type="submit" className="flex-1" loading={create.isPending}>Submit entry</Button>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
