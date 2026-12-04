import { useQuery } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { Absence, AbsenceBalance, AbsenceType, PersonRef, PublicHoliday } from '@/types/models';

const KEY = ['absences'] as const;

export const ABSENCE_LABEL: Record<AbsenceType, string> = {
  vacation: 'Vacation',
  sick: 'Sick leave',
  unpaid_vacation: 'Unpaid vacation day',
  unpaid_absence: 'Unpaid absence',
};

export type AbsenceWithPerson = Absence & PersonRef;

export function useMyAbsences(userId: string) {
  return useQuery({
    queryKey: [...KEY, 'mine', userId],
    queryFn: async () =>
      unwrap<Absence[]>(
        await supabase.from('absences').select('*').eq('user_id', userId).order('start_date', { ascending: false }),
      ),
  });
}

export function useBalance(userId: string, year: number) {
  return useQuery({
    queryKey: [...KEY, 'balance', userId, year],
    queryFn: async () =>
      unwrap<AbsenceBalance | null>(
        await supabase.from('absence_balances').select('*').eq('user_id', userId).eq('year', year).maybeSingle(),
      ),
  });
}

export function useRequestsToReview(userId: string) {
  return useQuery({
    queryKey: [...KEY, 'review'],
    queryFn: async () =>
      unwrap<AbsenceWithPerson[]>(
        await supabase
          .from('absences')
          .select('*, profile:profiles!absences_user_id_fkey(full_name)')
          .eq('status', 'pending')
          .neq('user_id', userId)
          .order('start_date'),
      ),
  });
}

/** Approved absences overlapping a date range — used by the planner to grey out days. */
export function useApprovedAbsences(from: string, to: string) {
  return useQuery({
    queryKey: [...KEY, 'approved', from, to],
    queryFn: async () =>
      unwrap<Absence[]>(
        await supabase.from('absences').select('*').eq('status', 'approved').lte('start_date', to).gte('end_date', from),
      ),
  });
}

export function useHolidays() {
  return useQuery({
    queryKey: ['holidays'],
    staleTime: 60 * 60_000,
    queryFn: async () =>
      unwrap<PublicHoliday[]>(await supabase.from('public_holidays').select('*').order('holiday_date')),
  });
}

export interface AbsenceRequestInput {
  userId: string;
  type: AbsenceType;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export function useRequestAbsence() {
  return useAction(
    async (input: AbsenceRequestInput) =>
      unwrap<Absence>(
        await supabase
          .from('absences')
          .insert({
            user_id: input.userId,
            type: input.type,
            start_date: input.startDate,
            end_date: input.endDate,
            reason: input.type === 'sick' ? null : input.reason,
          })
          .select()
          .single(),
      ),
    {
      success: (a) => (a.type === 'sick' ? 'Sick leave reported. Get well soon!' : `Request sent (${a.days} working days)`),
      invalidate: [KEY],
    },
  );
}

export function useCancelAbsence() {
  return useAction(
    async (id: string) => unwrap<Absence>(await supabase.rpc('cancel_absence', { p_absence_id: id })),
    { success: 'Request withdrawn', invalidate: [KEY] },
  );
}

export function useReviewAbsence() {
  return useAction(
    async ({ id, approve, note }: { id: string; approve: boolean; note?: string }) =>
      unwrap<Absence>(await supabase.rpc('review_absence', { p_absence_id: id, p_approve: approve, p_note: note ?? null })),
    {
      success: (a) => (a.status === 'approved' ? 'Absence approved' : 'Absence rejected'),
      invalidate: [KEY, ['shifts']],
    },
  );
}
