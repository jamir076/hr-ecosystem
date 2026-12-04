import type { AppRole } from '@/types/models';

export const ROLES: readonly AppRole[] = ['employee', 'manager', 'admin'];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/**
 * Navigation guard only. Hiding a page is a convenience, not security:
 * every row the page loads is still filtered by RLS in the database.
 */
export function canAccess(role: AppRole, allowed?: readonly AppRole[]) {
  if (!allowed || allowed.length === 0) return true;
  return allowed.includes(role);
}

export const ROLE_LABEL: Record<AppRole, string> = {
  employee: 'Employee',
  manager: 'Manager',
  admin: 'Admin',
};
