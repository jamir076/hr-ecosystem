import { useEffect, useState } from 'react';
import { Clock, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/form';
import { useClockIn, useClockOut, useOpenSession } from '@/features/time';
import { formatMinutes, statutoryBreakMinutes } from '@/lib/time';
import type { WorkLog } from '@/types/models';

/** Seconds since clock-in, ticking live. */
export function useElapsedSeconds(session: WorkLog | null | undefined, everyMs = 1000) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!session) {
      setSeconds(0);
      return;
    }
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - new Date(session.clock_in).getTime()) / 1000)));
    tick();
    const timer = window.setInterval(tick, everyMs);
    return () => window.clearInterval(timer);
  }, [session, everyMs]);
  return seconds;
}

/** Clock-out confirmation: asks for the break and previews the legal minimum. */
export function ClockOutDialog({ open, onOpenChange, elapsedMinutes }: { open: boolean; onOpenChange: (o: boolean) => void; elapsedMinutes: number }) {
  const clockOut = useClockOut();
  const [breakMinutes, setBreakMinutes] = useState('0');
  const entered = Math.max(0, Number.parseInt(breakMinutes, 10) || 0);
  const applied = Math.max(entered, statutoryBreakMinutes(elapsedMinutes - entered));

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Clock out" description={`You have been working for ${formatMinutes(elapsedMinutes)}.`}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          clockOut.mutate({ breakMinutes: entered }, { onSuccess: () => onOpenChange(false) });
        }}
      >
        <Field label="Break taken (minutes)" hint={applied > entered ? `The legal minimum of ${applied} min will be applied.` : undefined}>
          {(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={600} value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} />}
        </Field>
        <Button type="submit" className="w-full" loading={clockOut.isPending}>Clock out</Button>
      </form>
    </Dialog>
  );
}

/** The header punch clock. In v1 this button had no click handler. */
export function ClockButton({ userId }: { userId: string }) {
  const { data: session } = useOpenSession(userId);
  const clockIn = useClockIn();
  const elapsed = Math.floor(useElapsedSeconds(session, 30_000) / 60);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!session) {
    return (
      <Button variant="outline" loading={clockIn.isPending} onClick={() => clockIn.mutate(undefined)} className="h-10">
        <Clock /> <span className="hidden sm:inline">Clock In</span>
      </Button>
    );
  }

  return (
    <>
      <Button variant="success" onClick={() => setConfirmOpen(true)} aria-label={`Clocked in for ${formatMinutes(elapsed)}. Clock out`} className="h-10">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
        </span>
        <span className="tabular-nums">{formatMinutes(elapsed)}</span>
        <Square className="!size-3" />
      </Button>
      <ClockOutDialog open={confirmOpen} onOpenChange={setConfirmOpen} elapsedMinutes={elapsed} />
    </>
  );
}
