import { useState } from 'react';
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useMyShifts } from '@/features/shifts';
import { GlassCard } from '@/components/ui/glass-card';
import { PageHeader } from '@/components/ui/display';
import { QueryState } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Month calendar of the employee's own published shifts. */
export function RosterPage() {
  const { userId } = useCurrentUser();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const gridStart = startOfWeek(month, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const shifts = useMyShifts(userId, gridStart.toISOString(), addMonths(gridStart, 2).toISOString());

  return (
    <>
      <PageHeader title="Roster Plan" icon={Calendar} description="Your published shifts. You get an inbox message whenever your plan changes." />
      <GlassCard>
        <div className="mb-4 flex items-center justify-between">
          <Button size="icon" variant="ghost" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft /></Button>
          <h2 className="text-lg font-semibold" aria-live="polite">{format(month, 'MMMM yyyy')}</h2>
          <Button size="icon" variant="ghost" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight /></Button>
        </div>

        <QueryState isLoading={shifts.isLoading} error={shifts.error}>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground" aria-hidden>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <ol className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dayShifts = (shifts.data ?? []).filter((s) => isSameDay(new Date(s.starts_at), day));
              return (
                <li
                  key={day.toISOString()}
                  className={cn(
                    'min-h-20 rounded-xl border p-1.5 text-left sm:min-h-24',
                    isSameMonth(day, month) ? 'border-glass-border/30 bg-glass-secondary/30' : 'border-transparent opacity-40',
                    isToday(day) && 'border-primary/60',
                  )}
                >
                  <time dateTime={format(day, 'yyyy-MM-dd')} className={cn('text-xs', isToday(day) && 'font-bold text-primary')}>
                    {format(day, 'd')}
                  </time>
                  {dayShifts.map((s) => (
                    <div key={s.id} className="mt-1 rounded-md bg-primary/20 px-1 py-0.5 text-[10px] font-medium text-primary sm:text-xs">
                      {format(new Date(s.starts_at), 'HH:mm')}–{format(new Date(s.ends_at), 'HH:mm')}
                    </div>
                  ))}
                </li>
              );
            })}
          </ol>
        </QueryState>
      </GlassCard>
    </>
  );
}
