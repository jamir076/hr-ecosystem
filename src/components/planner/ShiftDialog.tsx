import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { useCreateShifts } from '@/features/shifts';
import { shiftSchema, type ShiftValues } from '@/lib/validation';
import { isoDate, toRange } from '@/lib/time';
import { cn } from '@/lib/utils';
import type { Profile } from '@/types/models';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface ShiftDialogProps {
  departmentId: string;
  weekStart: Date;
  people: Pick<Profile, 'id' | 'full_name'>[];
}

/** Plan one shift or a whole week in one go. Saved as drafts until published. */
export function ShiftDialog({ departmentId, weekStart, people }: ShiftDialogProps) {
  const [open, setOpen] = useState(false);
  const create = useCreateShifts();
  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<ShiftValues>({
    resolver: zodResolver(shiftSchema),
    defaultValues: { userId: '', weekStart: isoDate(weekStart), days: [0, 1, 2, 3, 4], start: '09:00', end: '17:00', note: '' },
  });

  const onSubmit = handleSubmit((raw) => {
    const values = shiftSchema.parse(raw);
    const rows = values.days.map((offset) => {
      const day = new Date(weekStart);
      day.setDate(day.getDate() + offset);
      const range = toRange(isoDate(day), values.start, values.end);
      return {
        user_id: values.userId,
        department_id: departmentId,
        starts_at: range.start.toISOString(),
        ends_at: range.end.toISOString(),
        note: values.note,
      };
    });
    create.mutate(rows, { onSuccess: () => { setOpen(false); reset(); } });
  });

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={people.length === 0}>
        <CalendarPlus /> Add shifts
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Add shifts" description="Saved as drafts. Employees see them after you publish.">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Employee" error={errors.userId?.message}>
            {(p) => (
              <Select {...p} {...register('userId')}>
                <option value="">Select a person</option>
                {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
              </Select>
            )}
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Days</legend>
            <Controller
              control={control}
              name="days"
              render={({ field }) => (
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((label, i) => {
                    const on = field.value.includes(i);
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => field.onChange(on ? field.value.filter((d) => d !== i) : [...field.value, i].sort())}
                        className={cn(
                          'h-9 w-11 rounded-lg border text-sm transition-colors',
                          on ? 'border-primary/50 bg-primary/20 text-primary' : 'border-glass-border/50 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            />
            {errors.days && <p className="mt-1 text-xs text-danger">{errors.days.message}</p>}
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" error={errors.start?.message}>
              {(p) => <Input {...p} type="time" {...register('start')} />}
            </Field>
            <Field label="End" error={errors.end?.message}>
              {(p) => <Input {...p} type="time" {...register('end')} />}
            </Field>
          </div>
          <Field label="Note (optional)" error={errors.note?.message}>
            {(p) => <Textarea {...p} rows={2} maxLength={300} {...register('note')} />}
          </Field>
          <p className="text-xs text-muted-foreground">
            The database refuses double bookings and days of approved leave. If one day clashes, nothing is saved.
          </p>
          <Button type="submit" className="w-full" loading={create.isPending}>Add as draft</Button>
        </form>
      </Dialog>
    </>
  );
}
