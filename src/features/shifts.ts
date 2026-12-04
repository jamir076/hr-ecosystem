import { useQuery } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { PersonRef, Shift } from '@/types/models';

const KEY = ['shifts'] as const;

export type ShiftWithPerson = Shift & PersonRef;

/** The caller's own shifts. Drafts never arrive here: RLS hides them from employees. */
export function useMyShifts(userId: string, fromIso: string, toIso: string) {
  return useQuery({
    queryKey: [...KEY, 'mine', userId, fromIso, toIso],
    queryFn: async () =>
      unwrap<Shift[]>(
        await supabase
          .from('shifts')
          .select('*')
          .eq('user_id', userId)
          .neq('status', 'cancelled')
          .gte('starts_at', fromIso)
          .lt('starts_at', toIso)
          .order('starts_at'),
      ),
  });
}

export function useStoreShifts(departmentId: string | null, fromIso: string, toIso: string) {
  return useQuery({
    queryKey: [...KEY, 'store', departmentId, fromIso, toIso],
    enabled: Boolean(departmentId),
    queryFn: async () =>
      unwrap<ShiftWithPerson[]>(
        await supabase
          .from('shifts')
          .select('*, profile:profiles!shifts_user_id_fkey(full_name)')
          .eq('department_id', departmentId!)
          .neq('status', 'cancelled')
          .gte('starts_at', fromIso)
          .lt('starts_at', toIso)
          .order('starts_at'),
      ),
  });
}

/** Shifts in a window, for one store or (admins) all stores. RLS scopes the rows. */
export function useShiftsInRange(fromIso: string, toIso: string, departmentId?: string | null) {
  return useQuery({
    queryKey: [...KEY, 'range', departmentId ?? 'all', fromIso, toIso],
    queryFn: async () => {
      let query = supabase
        .from('shifts')
        .select('*, profile:profiles!shifts_user_id_fkey(full_name, job_title)')
        .neq('status', 'cancelled')
        .gte('starts_at', fromIso)
        .lt('starts_at', toIso)
        .order('starts_at');
      if (departmentId) query = query.eq('department_id', departmentId);
      return unwrap<(Shift & { profile: { full_name: string; job_title: string | null } | null })[]>(await query);
    },
  });
}

export interface NewShift {
  user_id: string;
  department_id: string;
  starts_at: string;
  ends_at: string;
  note: string | null;
}

/** One request for a whole week: the insert is atomic, so either every shift is created or none. */
export function useCreateShifts() {
  return useAction(
    async (shifts: NewShift[]) => unwrap<Shift[]>(await supabase.from('shifts').insert(shifts).select()),
    { success: (rows) => `${rows.length} shift${rows.length === 1 ? '' : 's'} added as draft`, invalidate: [KEY] },
  );
}

export function useDeleteShift() {
  return useAction(
    async (id: string) => unwrap(await supabase.from('shifts').delete().eq('id', id)),
    { success: 'Shift removed', invalidate: [KEY] },
  );
}

/** Publishing flips drafts to published; the database notifies each employee. */
export function usePublishShifts() {
  return useAction(
    async ({ departmentId, fromIso, toIso }: { departmentId: string; fromIso: string; toIso: string }) =>
      unwrap<Shift[]>(
        await supabase
          .from('shifts')
          .update({ status: 'published' })
          .eq('department_id', departmentId)
          .eq('status', 'draft')
          .gte('starts_at', fromIso)
          .lt('starts_at', toIso)
          .select(),
      ),
    {
      success: (rows) => (rows.length ? `${rows.length} shifts published. Your team has been notified.` : 'No drafts to publish'),
      invalidate: [KEY],
    },
  );
}
