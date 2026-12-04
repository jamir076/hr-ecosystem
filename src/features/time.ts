import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { PersonRef, WorkLog } from '@/types/models';

const KEY = ['work_logs'] as const;
const WITH_PERSON = '*, profile:profiles!work_logs_user_id_fkey(full_name)';

export type WorkLogWithPerson = WorkLog & PersonRef;

export function useMyWorkLogs(userId: string, days = 60) {
  return useQuery({
    queryKey: [...KEY, 'mine', userId, days],
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86_400_000).toISOString();
      return unwrap<WorkLog[]>(
        await supabase.from('work_logs').select('*').eq('user_id', userId).gte('clock_in', since).order('clock_in', { ascending: false }),
      );
    },
  });
}

export function useOpenSession(userId: string) {
  return useQuery({
    queryKey: [...KEY, 'open', userId],
    queryFn: async () =>
      unwrap<WorkLog | null>(
        await supabase.from('work_logs').select('*').eq('user_id', userId).eq('status', 'open').maybeSingle(),
      ),
  });
}

/** Submitted entries the caller may review. RLS limits this to their store (or all, for admins). */
export function useEntriesToReview(userId: string) {
  return useQuery({
    queryKey: [...KEY, 'review'],
    queryFn: async () =>
      unwrap<WorkLogWithPerson[]>(
        await supabase.from('work_logs').select(WITH_PERSON).eq('status', 'submitted').neq('user_id', userId).order('clock_in'),
      ),
  });
}

/** Who is clocked in right now, kept live through Supabase Realtime. */
export function useLiveSessions() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`live-sessions-${crypto.randomUUID()}`) // unique per subscriber
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_logs' }, () => {
        void queryClient.invalidateQueries({ queryKey: [...KEY, 'live'] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: [...KEY, 'live'],
    queryFn: async () =>
      unwrap<WorkLogWithPerson[]>(await supabase.from('work_logs').select(WITH_PERSON).eq('status', 'open')),
  });
}

/** Every entry the caller may see in a time window (own, team or company — RLS decides). */
export function useWorkLogsInRange(fromIso: string, toIso: string) {
  return useQuery({
    queryKey: [...KEY, 'range', fromIso, toIso],
    queryFn: async () =>
      unwrap<WorkLog[]>(
        await supabase.from('work_logs').select('*').gte('clock_in', fromIso).lt('clock_in', toIso),
      ),
  });
}

export function useClockIn() {
  return useAction(
    async () => unwrap<WorkLog>(await supabase.rpc('clock_in')),
    { success: 'Clocked in. Have a good shift!', invalidate: [KEY] },
  );
}

export function useClockOut() {
  return useAction(
    async ({ breakMinutes, note }: { breakMinutes: number; note?: string }) =>
      unwrap<WorkLog>(await supabase.rpc('clock_out', { p_break_minutes: breakMinutes, p_note: note ?? null })),
    { success: 'Clocked out. Your entry was sent for approval.', invalidate: [KEY] },
  );
}

export interface ManualEntryInput {
  userId: string;
  departmentId: string | null;
  clockIn: string;
  clockOut: string;
  breakMinutes: number;
  note: string | null;
}

export function useCreateManualEntry() {
  return useAction(
    async (input: ManualEntryInput) =>
      unwrap<WorkLog>(
        await supabase
          .from('work_logs')
          .insert({
            user_id: input.userId,
            department_id: input.departmentId,
            clock_in: input.clockIn,
            clock_out: input.clockOut,
            break_minutes: input.breakMinutes,
            note: input.note,
          })
          .select()
          .single(),
      ),
    { success: 'Time entry submitted for approval', invalidate: [KEY] },
  );
}

export function useDeleteEntry() {
  return useAction(
    async (id: string) => unwrap(await supabase.from('work_logs').delete().eq('id', id)),
    { success: 'Entry deleted', invalidate: [KEY] },
  );
}

export function useReviewEntry() {
  return useAction(
    async ({ id, approve, note }: { id: string; approve: boolean; note?: string }) =>
      unwrap<WorkLog>(await supabase.rpc('review_work_log', { p_log_id: id, p_approve: approve, p_note: note ?? null })),
    { success: (log) => (log.status === 'approved' ? 'Entry approved' : 'Entry rejected'), invalidate: [KEY] },
  );
}
