import { useState } from 'react';
import { addDays, addWeeks, format, isSameDay, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Send, X } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useDepartments, usePeople } from '@/features/people';
import { useDeleteShift, usePublishShifts, useStoreShifts } from '@/features/shifts';
import { useApprovedAbsences } from '@/features/absences';
import { ShiftDialog } from '@/components/planner/ShiftDialog';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHero } from '@/components/ui/display';
import { EmptyState, QueryState } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { isoDate } from '@/lib/time';
import { cn } from '@/lib/utils';

export function PlannerPage() {
  const { role, profile } = useCurrentUser();
  const departments = useDepartments();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  // Managers plan their own store only; admins pick one.
  const [chosen, setChosen] = useState<string | null>(null);
  const departmentId = role === 'manager' ? profile.department_id : chosen ?? departments.data?.[0]?.id ?? null;

  const weekEnd = addDays(weekStart, 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const people = usePeople(departmentId);
  const shifts = useStoreShifts(departmentId, weekStart.toISOString(), weekEnd.toISOString());
  const absences = useApprovedAbsences(isoDate(weekStart), isoDate(addDays(weekStart, 6)));
  const publish = usePublishShifts();
  const remove = useDeleteShift();

  const active = (people.data ?? []).filter((p) => p.is_active);
  const drafts = (shifts.data ?? []).filter((s) => s.status === 'draft').length;

  if (role === 'manager' && !departmentId) {
    return <EmptyState title="No store assigned">Ask an admin to assign you to a store before planning.</EmptyState>;
  }

  return (
    <>
      <PageHero
        title="Make a Roster"
        subtitle={[role === 'manager' ? profile.department?.name : 'All Departments', 'Draft the week, then publish']}
        actions={
          departmentId && (
            <>
              <ShiftDialog departmentId={departmentId} weekStart={weekStart} people={active} />
              <Button
                variant="outline"
                disabled={drafts === 0}
                loading={publish.isPending}
                onClick={() => publish.mutate({ departmentId, fromIso: weekStart.toISOString(), toIso: weekEnd.toISOString() })}
              >
                <Send /> Publish week{drafts ? ` (${drafts})` : ''}
              </Button>
            </>
          )
        }
      />

      <GlassCard>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="ghost" aria-label="Previous week" onClick={() => setWeekStart(addWeeks(weekStart, -1))}><ChevronLeft /></Button>
            <h2 className="min-w-48 text-center font-semibold" aria-live="polite">
              {format(weekStart, 'd MMM')} – {format(addDays(weekStart, 6), 'd MMM yyyy')}
            </h2>
            <Button size="icon" variant="ghost" aria-label="Next week" onClick={() => setWeekStart(addWeeks(weekStart, 1))}><ChevronRight /></Button>
          </div>
          {role === 'admin' && (
            <Field label="Store" className="sm:w-56">
              {(p) => (
                <Select {...p} value={departmentId ?? ''} onChange={(e) => setChosen(e.target.value)}>
                  {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              )}
            </Field>
          )}
        </div>

        <QueryState isLoading={people.isLoading || shifts.isLoading} error={people.error ?? shifts.error}>
          {active.length === 0 ? (
            <EmptyState title="Nobody works in this store yet" />
          ) : (
            <div className="-mx-6 overflow-x-auto px-6">
              <table className="w-full min-w-[820px] table-fixed text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="w-40 pb-2 text-left text-xs font-medium uppercase text-muted-foreground">Employee</th>
                    {days.map((d) => (
                      <th key={d.toISOString()} scope="col" className="pb-2 text-center text-xs font-medium text-muted-foreground">
                        {format(d, 'EEE d')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {active.map((person) => (
                    <tr key={person.id} className="border-t border-glass-border/20">
                      <th scope="row" className="truncate py-2 pr-2 text-left font-medium">{person.full_name}</th>
                      {days.map((day) => {
                        const onLeave = (absences.data ?? []).some(
                          (a) => a.user_id === person.id && a.start_date <= isoDate(day) && a.end_date >= isoDate(day),
                        );
                        const cell = (shifts.data ?? []).filter((s) => s.user_id === person.id && isSameDay(new Date(s.starts_at), day));
                        return (
                          <td key={day.toISOString()} className={cn('p-1 align-top', onLeave && 'bg-warning/5')}>
                            {onLeave && <p className="rounded-md bg-warning/15 px-1 py-0.5 text-center text-[11px] text-warning">On leave</p>}
                            {cell.map((s) => (
                              <div
                                key={s.id}
                                className={cn(
                                  'group mb-1 flex items-center justify-between rounded-md px-1.5 py-1 text-xs',
                                  s.status === 'draft' ? 'border border-dashed border-primary/40 text-primary/80' : 'bg-primary/20 text-primary',
                                )}
                              >
                                <span className="tabular-nums">{format(new Date(s.starts_at), 'HH:mm')}–{format(new Date(s.ends_at), 'HH:mm')}</span>
                                <button
                                  type="button"
                                  aria-label={`Remove shift ${format(new Date(s.starts_at), 'EEE HH:mm')} for ${person.full_name}`}
                                  className="rounded opacity-60 hover:opacity-100"
                                  onClick={() => window.confirm('Remove this shift?') && remove.mutate(s.id)}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryState>
        <p className="mt-4 text-xs text-muted-foreground">Dashed = draft (only you can see it). Solid = published.</p>
      </GlassCard>
    </>
  );
}
