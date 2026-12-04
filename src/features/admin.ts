import { useQuery } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type { AuditEntry, Department, HoursReportRow, PublicHoliday, SystemSetting } from '@/types/models';

export function useSaveDepartment() {
  return useAction(
    async ({ id, name, address, is_active }: Partial<Department> & { name: string }) => {
      const row = { name: name.trim(), address: address?.trim() || null, is_active: is_active ?? true };
      return unwrap<Department>(
        id
          ? await supabase.from('departments').update(row).eq('id', id).select().single()
          : await supabase.from('departments').insert(row).select().single(),
      );
    },
    { success: 'Store saved', invalidate: [['departments']] },
  );
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => unwrap<SystemSetting[]>(await supabase.from('system_settings').select('*').order('key')),
  });
}

export function useSaveSetting() {
  return useAction(
    async ({ key, value }: { key: string; value: unknown }) =>
      unwrap(await supabase.from('system_settings').update({ value }).eq('key', key)),
    { success: 'Setting saved', invalidate: [['settings']] },
  );
}

export function useAddHoliday() {
  return useAction(
    async (holiday: PublicHoliday) => unwrap(await supabase.from('public_holidays').insert(holiday)),
    { success: 'Holiday added', invalidate: [['holidays']] },
  );
}

export function useDeleteHoliday() {
  return useAction(
    async (date: string) => unwrap(await supabase.from('public_holidays').delete().eq('holiday_date', date)),
    { success: 'Holiday removed', invalidate: [['holidays']] },
  );
}

export function useAuditTrail(table: string | null) {
  return useQuery({
    queryKey: ['audit', table],
    queryFn: async () => {
      let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
      if (table) query = query.eq('table_name', table);
      return unwrap<AuditEntry[]>(await query);
    },
  });
}

/** One RPC for every role: RLS scopes the rows to the caller's store or company. */
export function useHoursReport(from: string, to: string) {
  return useQuery({
    queryKey: ['report', from, to],
    queryFn: async () => unwrap<HoursReportRow[]>(await supabase.rpc('hours_report', { p_from: from, p_to: to })),
  });
}
