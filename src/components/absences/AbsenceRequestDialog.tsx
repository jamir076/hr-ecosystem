import { useState } from 'react';
import type { ButtonProps } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { ABSENCE_LABEL, useHolidays, useRequestAbsence } from '@/features/absences';
import { absenceSchema, type AbsenceValues } from '@/lib/validation';
import { isoDate, workingDays } from '@/lib/time';
import type { AbsenceType } from '@/types/models';

export function AbsenceRequestDialog({ userId, vacationLeft, label = 'Request Absence', buttonVariant = 'primary', buttonClassName }: {
  userId: string;
  vacationLeft: number | null;
  label?: string;
  buttonVariant?: ButtonProps['variant'];
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const request = useRequestAbsence();
  const { data: holidays = [] } = useHolidays();

  const today = isoDate(new Date());
  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<AbsenceValues>({
    resolver: zodResolver(absenceSchema),
    defaultValues: { type: 'vacation', startDate: today, endDate: today, reason: '' },
  });

  const [type, startDate, endDate] = watch(['type', 'startDate', 'endDate']);
  const days = startDate && endDate && endDate >= startDate
    ? workingDays(startDate, endDate, new Set(holidays.map((h) => h.holiday_date)))
    : 0;
  const overBudget = type === 'vacation' && vacationLeft !== null && days > vacationLeft;

  const onSubmit = handleSubmit((raw) => {
    const values = absenceSchema.parse(raw);
    request.mutate(
      { userId, type: values.type, startDate: values.startDate, endDate: values.endDate, reason: values.reason },
      { onSuccess: () => { setOpen(false); reset(); } },
    );
  });

  return (
    <>
      <Button variant={buttonVariant} className={buttonClassName} onClick={() => setOpen(true)}>
        <CalendarPlus /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Request absence" icon={<CalendarPlus className="h-5 w-5 text-primary" />}>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Type" error={errors.type?.message}>
            {(p) => (
              <Select {...p} {...register('type')}>
                {(Object.keys(ABSENCE_LABEL) as AbsenceType[]).map((t) => (
                  <option key={t} value={t}>{ABSENCE_LABEL[t]}</option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" error={errors.startDate?.message}>
              {(p) => <Input {...p} type="date" min={type === 'sick' ? undefined : today} {...register('startDate')} />}
            </Field>
            <Field label="Until" error={errors.endDate?.message}>
              {(p) => <Input {...p} type="date" min={startDate} {...register('endDate')} />}
            </Field>
          </div>

          {type === 'sick' ? (
            <p className="rounded-xl bg-glass-secondary/60 p-3 text-xs text-muted-foreground">
              Sick leave is recorded without a reason, to protect your health data. Upload your doctor's note under
              Documents — only you and HR can see it.
            </p>
          ) : (
            <Field label="Note for your manager (optional)" error={errors.reason?.message}>
              {(p) => <Textarea {...p} rows={2} maxLength={500} {...register('reason')} />}
            </Field>
          )}

          <div className={overBudget ? 'rounded-xl bg-danger/10 p-3 text-sm text-danger' : 'rounded-xl bg-primary/10 p-3 text-sm'} aria-live="polite">
            <span className="font-medium">{days}</span> working day{days === 1 ? '' : 's'}
            {type === 'vacation' && vacationLeft !== null && <span className="text-muted-foreground"> · {vacationLeft} left this year</span>}
          </div>

          <Button type="submit" className="w-full" loading={request.isPending} disabled={days === 0 || overBudget}>
            {type === 'sick' ? 'Report sick leave' : 'Send request'}
          </Button>
        </form>
      </Dialog>
    </>
  );
}
