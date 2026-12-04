import { useQuery } from '@tanstack/react-query';
import { supabase, unwrap } from '@/lib/supabase';
import { useAction } from '@/lib/query';
import type {
  AppRole, Department, EmployeeBank, EmployeePayroll, EmployeePersonal, Profile, ProfileWithRole,
} from '@/types/models';

const PEOPLE = ['people'] as const;

export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: async () => unwrap<Department[]>(await supabase.from('departments').select('*').order('name')),
  });
}

/**
 * Everyone the caller may see. The same query returns a manager's store or
 * the whole company for an admin — RLS decides, not this code.
 */
export function usePeople(departmentId?: string | null) {
  return useQuery({
    queryKey: [...PEOPLE, departmentId ?? 'all'],
    queryFn: async () => {
      let query = supabase
        .from('profiles')
        .select('*, department:departments(id, name), user_roles(role)')
        .order('full_name');
      if (departmentId) query = query.eq('department_id', departmentId);
      return unwrap<ProfileWithRole[]>(await query);
    },
  });
}

type Editable<T> = Partial<Omit<T, 'user_id'>>;

const SECTION_TABLE = {
  personal: 'employee_personal',
  payroll: 'employee_payroll',
  bank: 'employee_bank',
} as const;

type SectionRow = {
  personal: EmployeePersonal;
  payroll: EmployeePayroll;
  bank: EmployeeBank;
};

export function useSensitiveSection<S extends keyof SectionRow>(section: S, userId: string) {
  return useQuery({
    queryKey: [...PEOPLE, section, userId],
    queryFn: async () =>
      unwrap<SectionRow[S] | null>(
        await supabase.from(SECTION_TABLE[section]).select('*').eq('user_id', userId).maybeSingle(),
      ),
  });
}

export function useUpdateSensitiveSection<S extends keyof SectionRow>(section: S, userId: string) {
  return useAction(
    async (values: Editable<SectionRow[S]>) =>
      unwrap<SectionRow[S]>(
        await supabase.from(SECTION_TABLE[section]).update(values as Record<string, unknown>).eq('user_id', userId).select().single(),
      ),
    { success: 'Saved', invalidate: [[...PEOPLE, section, userId]] },
  );
}

export function useUpdateProfile(userId: string) {
  return useAction(
    async (values: Partial<Omit<Profile, 'id' | 'email'>>) =>
      unwrap<Profile>(await supabase.from('profiles').update(values).eq('id', userId).select().single()),
    { success: 'Profile saved', invalidate: [PEOPLE, ['me']] },
  );
}

export function useUpdateRole() {
  return useAction(
    async ({ userId, role }: { userId: string; role: AppRole }) =>
      unwrap(await supabase.from('user_roles').update({ role }).eq('user_id', userId)),
    { success: 'Role updated', invalidate: [PEOPLE] },
  );
}

export interface InviteInput {
  email: string;
  fullName: string;
  role: AppRole;
  departmentId: string | null;
  jobTitle: string | null;
}

/** Runs server-side in an Edge Function, which holds the service key and re-checks that the caller is an admin. */
export function useInviteEmployee() {
  return useAction(
    async (input: InviteInput) => {
      const { data, error } = await supabase.functions.invoke('invite-user', { body: input });
      if (error) throw new Error((data as { error?: string } | null)?.error ?? error.message);
      return data as { userId: string };
    },
    { success: 'Invitation sent', invalidate: [PEOPLE] },
  );
}
