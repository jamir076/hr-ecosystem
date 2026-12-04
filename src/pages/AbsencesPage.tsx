import { format } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { ABSENCE_LABEL, useBalance, useCancelAbsence, useMyAbsences } from '@/features/absences';
import { AbsenceRequestDialog } from '@/components/absences/AbsenceRequestDialog';
import { PageHeader, Progress, Section, StatusBadge } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { isoDate } from '@/lib/time';

function period(start: string, end: string) {
  const s = new Date(start);
  const e = new Date(end);
  if (start === end) return format(s, 'MMM d, yyyy');
  return s.getMonth() === e.getMonth() ? `${format(s, 'MMM d')}-${format(e, 'd, yyyy')}` : `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`;
}

export function AbsencesPage() {
  const { userId } = useCurrentUser();
  const year = new Date().getFullYear();
  const balance = useBalance(userId, year).data;
  const absences = useMyAbsences(userId);
  const cancel = useCancelAbsence();
  const today = isoDate(new Date());

  const total = balance?.vacation_days_total ?? 25;
  const used = balance?.vacation_days_used ?? 0;
  const left = total - used;

  return (
    <>
      <PageHeader title="Absences" icon={CalendarDays} actions={<AbsenceRequestDialog userId={userId} vacationLeft={left} />} />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Section title="Vacation Balance">
          <div className="py-4 text-center">
            <p className="text-5xl font-bold text-primary">{left}</p>
            <p className="mt-2 text-lg text-muted-foreground">Days remaining</p>
            <p className="mt-2 text-sm text-muted-foreground">Used: {used} days / Total: {total} days</p>
            <div className="mx-auto mt-5 max-w-xs"><Progress value={used} max={total} label="Vacation used" /></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 text-center text-sm">
            <div><p className="text-xl font-semibold text-warning">{balance?.sick_days ?? 0}</p><p className="text-muted-foreground">Sick days</p></div>
            <div><p className="text-xl font-semibold text-accent">{balance?.unpaid_days ?? 0}</p><p className="text-muted-foreground">Unpaid days</p></div>
          </div>
        </Section>

        <Section title="Recent Requests">
          <QueryState isLoading={absences.isLoading} error={absences.error}>
            {absences.data?.length ? (
              <ul className="space-y-3">
                {absences.data.map((a) => {
                  const canWithdraw = a.status === 'pending' || (a.status === 'approved' && a.start_date > today);
                  return (
                    <li key={a.id} className="row-card flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="flex items-center gap-2 text-lg font-medium">{ABSENCE_LABEL[a.type]} <StatusBadge status={a.status} /></p>
                        <p className="text-muted-foreground">{period(a.start_date, a.end_date)}</p>
                        {a.review_note && <p className="mt-1 text-xs text-muted-foreground">{a.review_note}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-medium">{a.days} {a.days === 1 ? 'day' : 'days'}</span>
                        {canWithdraw && (
                          <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={() => { if (window.confirm('Withdraw this request?')) cancel.mutate(a.id); }}>
                            Withdraw
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState title="No absences yet" />}
          </QueryState>
        </Section>
      </div>
    </>
  );
}
